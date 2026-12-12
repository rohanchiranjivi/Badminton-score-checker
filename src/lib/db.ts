import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  createInitialScoringState,
  type CompletedGame,
  type MatchStatus,
  type ScoringState,
  type Side,
} from '@/lib/scoring';

export interface TournamentRecord {
  id: string;
  name: string;
  venue: string;
  createdAt: string;
}

export interface PlayerRecord {
  id: string;
  tournamentId: string;
  name: string;
  club: string;
}

export interface UmpireRecord {
  id: string;
  tournamentId: string;
  name: string;
  accessCode: string;
}

export interface MatchRecord {
  id: string;
  tournamentId: string;
  playerAId: string;
  playerBId: string;
  playerAName: string;
  playerBName: string;
  playerAClub: string;
  playerBClub: string;
  umpireId: string | null;
  umpireName: string | null;
  court: string;
  status: MatchStatus;
  scoreA: number;
  scoreB: number;
  gamesWonA: number;
  gamesWonB: number;
  games: CompletedGame[];
  history: ScoringState['history'];
  winnerSide: Side | null;
  winnerName: string | null;
  updatedAt: string;
}

const globalForDb = globalThis as unknown as {
  sbSqlite: DatabaseSync | undefined;
};

function getDb(): DatabaseSync {
  if (globalForDb.sbSqlite) return globalForDb.sbSqlite;

  const dbPath = path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    process.env.DATABASE_PATH ?? './data/tournament.db'
  );
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS tournaments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      venue TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      club TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS umpires (
      id TEXT PRIMARY KEY,
      tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      access_code TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      player_a_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      player_b_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      umpire_id TEXT REFERENCES umpires(id) ON DELETE SET NULL,
      court TEXT NOT NULL DEFAULT 'Court 1',
      status TEXT NOT NULL DEFAULT 'UPCOMING',
      score_a INTEGER NOT NULL DEFAULT 0,
      score_b INTEGER NOT NULL DEFAULT 0,
      games_won_a INTEGER NOT NULL DEFAULT 0,
      games_won_b INTEGER NOT NULL DEFAULT 0,
      games_json TEXT NOT NULL DEFAULT '[]',
      history_json TEXT NOT NULL DEFAULT '[]',
      winner_side TEXT,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Safe migration if database file existed before umpire_id / access_code were added
  const umpCols = db.prepare('PRAGMA table_info(umpires)').all() as Array<{
    name: string;
  }>;
  if (!umpCols.some((c) => c.name === 'access_code')) {
    db.exec("ALTER TABLE umpires ADD COLUMN access_code TEXT NOT NULL DEFAULT ''");
  }

  const matchCols = db.prepare('PRAGMA table_info(matches)').all() as Array<{
    name: string;
  }>;
  if (!matchCols.some((c) => c.name === 'umpire_id')) {
    db.exec(
      'ALTER TABLE matches ADD COLUMN umpire_id TEXT REFERENCES umpires(id) ON DELETE SET NULL'
    );
  }

  globalForDb.sbSqlite = db;
  return db;
}

interface RawMatchRow {
  id: string;
  tournament_id: string;
  player_a_id: string;
  player_b_id: string;
  player_a_name: string;
  player_b_name: string;
  player_a_club: string;
  player_b_club: string;
  umpire_id: string | null;
  umpire_name: string | null;
  court: string;
  status: string;
  score_a: number;
  score_b: number;
  games_won_a: number;
  games_won_b: number;
  games_json: string;
  history_json: string;
  winner_side: string | null;
  updated_at: string;
}

function mapMatchRow(r: RawMatchRow): MatchRecord {
  const winnerSide =
    r.winner_side === 'A' || r.winner_side === 'B' ? r.winner_side : null;
  return {
    id: r.id,
    tournamentId: r.tournament_id,
    playerAId: r.player_a_id,
    playerBId: r.player_b_id,
    playerAName: r.player_a_name,
    playerBName: r.player_b_name,
    playerAClub: r.player_a_club,
    playerBClub: r.player_b_club,
    umpireId: r.umpire_id ?? null,
    umpireName: r.umpire_name ?? null,
    court: r.court,
    status: r.status as MatchStatus,
    scoreA: r.score_a,
    scoreB: r.score_b,
    gamesWonA: r.games_won_a,
    gamesWonB: r.games_won_b,
    games: JSON.parse(r.games_json) as CompletedGame[],
    history: JSON.parse(r.history_json) as ScoringState['history'],
    winnerSide,
    winnerName:
      winnerSide === 'A'
        ? r.player_a_name
        : winnerSide === 'B'
          ? r.player_b_name
          : null,
    updatedAt: r.updated_at,
  };
}

export function getTournamentOverview(): {
  tournament: TournamentRecord | null;
  players: PlayerRecord[];
  umpires: UmpireRecord[];
  matches: MatchRecord[];
} {
  const db = getDb();
  const tRow = db
    .prepare(
      'SELECT id, name, venue, created_at FROM tournaments ORDER BY created_at DESC LIMIT 1'
    )
    .get() as
    | { id: string; name: string; venue: string; created_at: string }
    | undefined;

  if (!tRow) {
    return { tournament: null, players: [], umpires: [], matches: [] };
  }

  const rawPlayers = db
    .prepare(
      'SELECT id, tournament_id AS tournamentId, name, club FROM players WHERE tournament_id = ? ORDER BY name ASC'
    )
    .all(tRow.id) as unknown as PlayerRecord[];

  const players: PlayerRecord[] = rawPlayers.map((p) => ({
    id: p.id,
    tournamentId: p.tournamentId,
    name: p.name,
    club: p.club,
  }));

  const rawUmpires = db
    .prepare(
      'SELECT id, tournament_id AS tournamentId, name, access_code AS accessCode FROM umpires WHERE tournament_id = ? ORDER BY name ASC'
    )
    .all(tRow.id) as unknown as UmpireRecord[];

  const umpires: UmpireRecord[] = rawUmpires.map((u) => ({
    id: u.id,
    tournamentId: u.tournamentId,
    name: u.name,
    accessCode: u.accessCode,
  }));

  const matchRows = db
    .prepare(
      `
      SELECT
        m.*,
        pa.name AS player_a_name,
        pa.club AS player_a_club,
        pb.name AS player_b_name,
        pb.club AS player_b_club,
        u.name AS umpire_name
      FROM matches m
      JOIN players pa ON pa.id = m.player_a_id
      JOIN players pb ON pb.id = m.player_b_id
      LEFT JOIN umpires u ON u.id = m.umpire_id
      WHERE m.tournament_id = ?
      ORDER BY
        CASE m.status WHEN 'LIVE' THEN 0 WHEN 'UPCOMING' THEN 1 ELSE 2 END,
        m.court ASC,
        m.created_at ASC
    `
    )
    .all(tRow.id) as unknown as RawMatchRow[];

  return {
    tournament: {
      id: tRow.id,
      name: tRow.name,
      venue: tRow.venue,
      createdAt: tRow.created_at,
    },
    players,
    umpires,
    matches: matchRows.map(mapMatchRow),
  };
}

export function createTournament(name: string, venue: string): TournamentRecord {
  const db = getDb();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO tournaments (id, name, venue, created_at) VALUES (?, ?, ?, ?)'
  ).run(id, name.trim(), venue.trim(), createdAt);
  return { id, name: name.trim(), venue: venue.trim(), createdAt };
}

export function addPlayer(
  tournamentId: string,
  name: string,
  club: string
): PlayerRecord {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO players (id, tournament_id, name, club, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, tournamentId, name.trim(), club.trim(), now);
  return { id, tournamentId, name: name.trim(), club: club.trim() };
}

export function updatePlayer(id: string, name: string, club: string) {
  const db = getDb();
  db.prepare('UPDATE players SET name = ?, club = ? WHERE id = ?').run(
    name.trim(),
    club.trim(),
    id
  );
}

export function deletePlayer(id: string) {
  const db = getDb();
  db.prepare('DELETE FROM players WHERE id = ?').run(id);
}

function generateUniqueUmpireCode(db: DatabaseSync): string {
  for (let i = 0; i < 20; i++) {
    const candidate = `UMP-${Math.floor(1000 + Math.random() * 9000)}`;
    const dup = db
      .prepare('SELECT id FROM umpires WHERE UPPER(access_code) = UPPER(?)')
      .get(candidate);
    if (!dup) return candidate;
  }
  return `UMP-${Date.now().toString().slice(-4)}`;
}

export function addUmpire(
  tournamentId: string,
  name: string,
  accessCode?: string
): UmpireRecord {
  const db = getDb();
  const normalized = accessCode?.trim().toUpperCase() || generateUniqueUmpireCode(db);
  const existing = db
    .prepare('SELECT id FROM umpires WHERE UPPER(access_code) = UPPER(?)')
    .get(normalized);
  if (existing) {
    throw new Error(`Special code "${normalized}" is already assigned to another umpire.`);
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO umpires (id, tournament_id, name, access_code, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, tournamentId, name.trim(), normalized, now);
  return { id, tournamentId, name: name.trim(), accessCode: normalized };
}

export function updateUmpire(id: string, name: string, accessCode?: string) {
  const db = getDb();
  const existingRow = db
    .prepare('SELECT id, access_code FROM umpires WHERE id = ?')
    .get(id) as { id: string; access_code: string } | undefined;
  if (!existingRow) return null;

  const nextCode =
    accessCode !== undefined && accessCode.trim()
      ? accessCode.trim().toUpperCase()
      : existingRow.access_code || generateUniqueUmpireCode(db);

  const dup = db
    .prepare('SELECT id FROM umpires WHERE UPPER(access_code) = UPPER(?) AND id != ?')
    .get(nextCode, id);
  if (dup) {
    throw new Error(`Special code "${nextCode}" is already assigned to another umpire.`);
  }

  db.prepare('UPDATE umpires SET name = ?, access_code = ? WHERE id = ?').run(
    name.trim(),
    nextCode,
    id
  );
  return { id, name: name.trim(), accessCode: nextCode };
}

export function findUmpireByNameAndCode(
  name: string,
  code: string
): UmpireRecord | null {
  const db = getDb();
  const cleanName = name.trim();
  const cleanCode = code.trim();
  if (!cleanName || !cleanCode) return null;

  const row = db
    .prepare(
      `SELECT id, tournament_id AS tournamentId, name, access_code AS accessCode
       FROM umpires
       WHERE LOWER(TRIM(name)) = LOWER(?)
         AND UPPER(TRIM(access_code)) = UPPER(?)
         AND access_code != ''
       LIMIT 1`
    )
    .get(cleanName, cleanCode) as unknown as UmpireRecord | undefined;

  if (!row) return null;
  return {
    id: row.id,
    tournamentId: row.tournamentId,
    name: row.name,
    accessCode: row.accessCode,
  };
}

export function deleteUmpire(id: string) {
  const db = getDb();
  db.prepare('DELETE FROM umpires WHERE id = ?').run(id);
}

export function createMatch(params: {
  tournamentId: string;
  playerAId: string;
  playerBId: string;
  umpireId?: string | null;
  court: string;
}): string {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const init = createInitialScoringState();
  db.prepare(
    `
    INSERT INTO matches (
      id, tournament_id, player_a_id, player_b_id, umpire_id, court, status,
      score_a, score_b, games_won_a, games_won_b, games_json, history_json,
      winner_side, updated_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    id,
    params.tournamentId,
    params.playerAId,
    params.playerBId,
    params.umpireId || null,
    params.court.trim() || 'Court 1',
    init.status,
    init.scoreA,
    init.scoreB,
    init.gamesWonA,
    init.gamesWonB,
    JSON.stringify(init.games),
    JSON.stringify(init.history),
    null,
    now,
    now
  );
  return id;
}

export function updateMatchDetails(
  id: string,
  fields: {
    playerAId?: string;
    playerBId?: string;
    umpireId?: string | null;
    court?: string;
    status?: MatchStatus;
  }
) {
  const db = getDb();
  const existing = getMatchById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextUmpireId =
    fields.umpireId !== undefined ? fields.umpireId || null : existing.umpireId;

  db.prepare(
    `UPDATE matches
     SET player_a_id = ?, player_b_id = ?, umpire_id = ?, court = ?, status = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    fields.playerAId ?? existing.playerAId,
    fields.playerBId ?? existing.playerBId,
    nextUmpireId,
    fields.court?.trim() || existing.court,
    fields.status ?? existing.status,
    now,
    id
  );
  return getMatchById(id);
}

export function deleteMatch(id: string) {
  const db = getDb();
  db.prepare('DELETE FROM matches WHERE id = ?').run(id);
}

export function getMatchById(id: string): MatchRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        m.*,
        pa.name AS player_a_name,
        pa.club AS player_a_club,
        pb.name AS player_b_name,
        pb.club AS player_b_club,
        u.name AS umpire_name
      FROM matches m
      JOIN players pa ON pa.id = m.player_a_id
      JOIN players pb ON pb.id = m.player_b_id
      LEFT JOIN umpires u ON u.id = m.umpire_id
      WHERE m.id = ?
    `
    )
    .get(id) as RawMatchRow | undefined;

  return row ? mapMatchRow(row) : null;
}

export function saveMatchScoringState(
  id: string,
  state: ScoringState
): MatchRecord | null {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `
    UPDATE matches
    SET status = ?, score_a = ?, score_b = ?,
        games_won_a = ?, games_won_b = ?,
        games_json = ?, history_json = ?,
        winner_side = ?, updated_at = ?
    WHERE id = ?
  `
  ).run(
    state.status,
    state.scoreA,
    state.scoreB,
    state.gamesWonA,
    state.gamesWonB,
    JSON.stringify(state.games),
    JSON.stringify(state.history),
    state.winnerSide,
    now,
    id
  );
  return getMatchById(id);
}
