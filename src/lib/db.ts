import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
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

type SqlParam = string | number | null;

interface DbDriver {
  all<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  get<T>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  run(sql: string, params?: SqlParam[]): Promise<void>;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS tournaments (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    venue TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    club TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS umpires (
    id TEXT PRIMARY KEY,
    tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    access_code TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS matches (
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
  )`,
];

const globalForDb = globalThis as unknown as {
  sbSqlite: DatabaseSync | undefined;
  sbPgPool: Pool | undefined;
  sbPgUrl: string | undefined;
  sbPgInitPromise: Promise<void> | undefined;
};

function getPostgresUrl(): string | null {
  const url =
    process.env.DATABASE_URL_POOLED ??
    process.env.POSTGRES_URL ??
    process.env.DATABASE_URL;
  return url && url.trim() ? url.trim() : null;
}

function toPgParamsSql(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

async function getPgPool(connectionString: string): Promise<Pool> {
  if (!globalForDb.sbPgPool || globalForDb.sbPgUrl !== connectionString) {
    const pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 10000,
    });
    attachDatabasePool(pool);
    globalForDb.sbPgPool = pool;
    globalForDb.sbPgUrl = connectionString;
    globalForDb.sbPgInitPromise = undefined;
  }

  if (!globalForDb.sbPgInitPromise) {
    const pool = globalForDb.sbPgPool;
    globalForDb.sbPgInitPromise = (async () => {
      for (const stmt of SCHEMA_STATEMENTS) {
        try {
          await pool.query(stmt);
        } catch (err) {
          const code = (err as { code?: string } | null)?.code;
          // Concurrent cold starts can race on CREATE TABLE IF NOT EXISTS type creation
          if (code !== '23505' && code !== '42P07') {
            throw err;
          }
        }
      }
    })().catch((err) => {
      globalForDb.sbPgInitPromise = undefined;
      throw err;
    });
  }

  await globalForDb.sbPgInitPromise;
  return globalForDb.sbPgPool;
}

async function getSqliteDb(): Promise<DatabaseSync> {
  if (globalForDb.sbSqlite) return globalForDb.sbSqlite;

  const { DatabaseSync: SqliteDatabase } = await import(
    /*turbopackIgnore: true*/ 'node:sqlite'
  );
  const dbPath = path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    process.env.DATABASE_PATH ?? './data/tournament.db'
  );
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new SqliteDatabase(dbPath);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    ${SCHEMA_STATEMENTS.join(';\n    ')};
  `);

  // Safe migration if local SQLite file existed before access_code / umpire_id were added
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

async function getDriver(): Promise<DbDriver> {
  const pgUrl = getPostgresUrl();
  if (pgUrl) {
    const pool = await getPgPool(pgUrl);
    return {
      async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
        const res = await pool.query(toPgParamsSql(sql), params);
        return res.rows as T[];
      },
      async get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
        const res = await pool.query(toPgParamsSql(sql), params);
        return res.rows[0] as T | undefined;
      },
      async run(sql: string, params: SqlParam[] = []): Promise<void> {
        await pool.query(toPgParamsSql(sql), params);
      },
    };
  }

  if (process.env.VERCEL) {
    throw new Error(
      'Database not configured on Vercel: connect a Postgres database (Neon, Prisma Postgres, or Supabase) in Vercel Storage to set DATABASE_URL or POSTGRES_URL.'
    );
  }

  const db = await getSqliteDb();
  return {
    async all<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      return db.prepare(sql).all(...params) as unknown as T[];
    },
    async get<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
      return db.prepare(sql).get(...params) as unknown as T | undefined;
    },
    async run(sql: string, params: SqlParam[] = []): Promise<void> {
      db.prepare(sql).run(...params);
    },
  };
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
    scoreA: Number(r.score_a),
    scoreB: Number(r.score_b),
    gamesWonA: Number(r.games_won_a),
    gamesWonB: Number(r.games_won_b),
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

export async function getTournamentOverview(): Promise<{
  tournament: TournamentRecord | null;
  players: PlayerRecord[];
  umpires: UmpireRecord[];
  matches: MatchRecord[];
}> {
  const db = await getDriver();
  const tRow = await db.get<{
    id: string;
    name: string;
    venue: string;
    created_at: string;
  }>('SELECT id, name, venue, created_at FROM tournaments ORDER BY created_at DESC LIMIT 1');

  if (!tRow) {
    return { tournament: null, players: [], umpires: [], matches: [] };
  }

  const [rawPlayers, rawUmpires, matchRows] = await Promise.all([
    db.all<PlayerRecord>(
      'SELECT id, tournament_id AS "tournamentId", name, club FROM players WHERE tournament_id = ? ORDER BY name ASC',
      [tRow.id]
    ),
    db.all<UmpireRecord>(
      'SELECT id, tournament_id AS "tournamentId", name, access_code AS "accessCode" FROM umpires WHERE tournament_id = ? ORDER BY name ASC',
      [tRow.id]
    ),
    db.all<RawMatchRow>(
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
    `,
      [tRow.id]
    ),
  ]);

  return {
    tournament: {
      id: tRow.id,
      name: tRow.name,
      venue: tRow.venue,
      createdAt: tRow.created_at,
    },
    players: rawPlayers.map((p) => ({
      id: p.id,
      tournamentId: p.tournamentId,
      name: p.name,
      club: p.club,
    })),
    umpires: rawUmpires.map((u) => ({
      id: u.id,
      tournamentId: u.tournamentId,
      name: u.name,
      accessCode: u.accessCode,
    })),
    matches: matchRows.map(mapMatchRow),
  };
}

export async function createTournament(
  name: string,
  venue: string
): Promise<TournamentRecord> {
  const db = await getDriver();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await db.run(
    'INSERT INTO tournaments (id, name, venue, created_at) VALUES (?, ?, ?, ?)',
    [id, name.trim(), venue.trim(), createdAt]
  );
  return { id, name: name.trim(), venue: venue.trim(), createdAt };
}

export async function addPlayer(
  tournamentId: string,
  name: string,
  club: string
): Promise<PlayerRecord> {
  const db = await getDriver();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.run(
    'INSERT INTO players (id, tournament_id, name, club, created_at) VALUES (?, ?, ?, ?, ?)',
    [id, tournamentId, name.trim(), club.trim(), now]
  );
  return { id, tournamentId, name: name.trim(), club: club.trim() };
}

export async function updatePlayer(id: string, name: string, club: string) {
  const db = await getDriver();
  await db.run('UPDATE players SET name = ?, club = ? WHERE id = ?', [
    name.trim(),
    club.trim(),
    id,
  ]);
}

export async function deletePlayer(id: string) {
  const db = await getDriver();
  await db.run('DELETE FROM players WHERE id = ?', [id]);
}

async function generateUniqueUmpireCode(db: DbDriver): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const candidate = `UMP-${Math.floor(1000 + Math.random() * 9000)}`;
    const dup = await db.get<{ id: string }>(
      'SELECT id FROM umpires WHERE UPPER(access_code) = UPPER(?)',
      [candidate]
    );
    if (!dup) return candidate;
  }
  return `UMP-${Date.now().toString().slice(-4)}`;
}

export async function addUmpire(
  tournamentId: string,
  name: string,
  accessCode?: string
): Promise<UmpireRecord> {
  const db = await getDriver();
  const normalized =
    accessCode?.trim().toUpperCase() || (await generateUniqueUmpireCode(db));
  const existing = await db.get<{ id: string }>(
    'SELECT id FROM umpires WHERE UPPER(access_code) = UPPER(?)',
    [normalized]
  );
  if (existing) {
    throw new Error(
      `Special code "${normalized}" is already assigned to another umpire.`
    );
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.run(
    'INSERT INTO umpires (id, tournament_id, name, access_code, created_at) VALUES (?, ?, ?, ?, ?)',
    [id, tournamentId, name.trim(), normalized, now]
  );
  return { id, tournamentId, name: name.trim(), accessCode: normalized };
}

export async function updateUmpire(
  id: string,
  name: string,
  accessCode?: string
) {
  const db = await getDriver();
  const existingRow = await db.get<{ id: string; access_code: string }>(
    'SELECT id, access_code FROM umpires WHERE id = ?',
    [id]
  );
  if (!existingRow) return null;

  const nextCode =
    accessCode !== undefined && accessCode.trim()
      ? accessCode.trim().toUpperCase()
      : existingRow.access_code || (await generateUniqueUmpireCode(db));

  const dup = await db.get<{ id: string }>(
    'SELECT id FROM umpires WHERE UPPER(access_code) = UPPER(?) AND id != ?',
    [nextCode, id]
  );
  if (dup) {
    throw new Error(
      `Special code "${nextCode}" is already assigned to another umpire.`
    );
  }

  await db.run('UPDATE umpires SET name = ?, access_code = ? WHERE id = ?', [
    name.trim(),
    nextCode,
    id,
  ]);
  return { id, name: name.trim(), accessCode: nextCode };
}

export async function findUmpireByNameAndCode(
  name: string,
  code: string
): Promise<UmpireRecord | null> {
  const db = await getDriver();
  const cleanName = name.trim();
  const cleanCode = code.trim();
  if (!cleanName || !cleanCode) return null;

  const row = await db.get<UmpireRecord>(
    `SELECT id, tournament_id AS "tournamentId", name, access_code AS "accessCode"
     FROM umpires
     WHERE LOWER(TRIM(name)) = LOWER(?)
       AND UPPER(TRIM(access_code)) = UPPER(?)
       AND access_code != ''
     LIMIT 1`,
    [cleanName, cleanCode]
  );

  if (!row) return null;
  return {
    id: row.id,
    tournamentId: row.tournamentId,
    name: row.name,
    accessCode: row.accessCode,
  };
}

export async function deleteUmpire(id: string) {
  const db = await getDriver();
  await db.run('DELETE FROM umpires WHERE id = ?', [id]);
}

export async function createMatch(params: {
  tournamentId: string;
  playerAId: string;
  playerBId: string;
  umpireId?: string | null;
  court: string;
}): Promise<string> {
  const db = await getDriver();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const init = createInitialScoringState();
  await db.run(
    `
    INSERT INTO matches (
      id, tournament_id, player_a_id, player_b_id, umpire_id, court, status,
      score_a, score_b, games_won_a, games_won_b, games_json, history_json,
      winner_side, updated_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
    [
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
      now,
    ]
  );
  return id;
}

export async function updateMatchDetails(
  id: string,
  fields: {
    playerAId?: string;
    playerBId?: string;
    umpireId?: string | null;
    court?: string;
    status?: MatchStatus;
  }
) {
  const db = await getDriver();
  const existing = await getMatchById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextUmpireId =
    fields.umpireId !== undefined ? fields.umpireId || null : existing.umpireId;

  await db.run(
    `UPDATE matches
     SET player_a_id = ?, player_b_id = ?, umpire_id = ?, court = ?, status = ?, updated_at = ?
     WHERE id = ?`,
    [
      fields.playerAId ?? existing.playerAId,
      fields.playerBId ?? existing.playerBId,
      nextUmpireId,
      fields.court?.trim() || existing.court,
      fields.status ?? existing.status,
      now,
      id,
    ]
  );
  return getMatchById(id);
}

export async function deleteMatch(id: string) {
  const db = await getDriver();
  await db.run('DELETE FROM matches WHERE id = ?', [id]);
}

export async function getMatchById(id: string): Promise<MatchRecord | null> {
  const db = await getDriver();
  const row = await db.get<RawMatchRow>(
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
    `,
    [id]
  );

  return row ? mapMatchRow(row) : null;
}

export async function saveMatchScoringState(
  id: string,
  state: ScoringState
): Promise<MatchRecord | null> {
  const db = await getDriver();
  const now = new Date().toISOString();
  await db.run(
    `
    UPDATE matches
    SET status = ?, score_a = ?, score_b = ?,
        games_won_a = ?, games_won_b = ?,
        games_json = ?, history_json = ?,
        winner_side = ?, updated_at = ?
    WHERE id = ?
  `,
    [
      state.status,
      state.scoreA,
      state.scoreB,
      state.gamesWonA,
      state.gamesWonB,
      JSON.stringify(state.games),
      JSON.stringify(state.history),
      state.winnerSide,
      now,
      id,
    ]
  );
  return getMatchById(id);
}
