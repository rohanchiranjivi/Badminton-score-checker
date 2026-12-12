export type Side = 'A' | 'B';
export type MatchStatus = 'UPCOMING' | 'LIVE' | 'FINISHED';

export const COURTS = [
  'Court 1',
  'Court 2',
  'Court 3',
  'Court 4',
  'Court 5',
] as const;

export type CourtName = (typeof COURTS)[number];

export function isValidCourt(value: string): value is CourtName {
  return (COURTS as readonly string[]).includes(value);
}

export interface CompletedGame {
  gameNumber: number;
  scoreA: number;
  scoreB: number;
  winner: Side;
}

export interface ScoreSnapshot {
  status: MatchStatus;
  scoreA: number;
  scoreB: number;
  gamesWonA: number;
  gamesWonB: number;
  games: CompletedGame[];
  winnerSide: Side | null;
}

export interface ScoringState extends ScoreSnapshot {
  history: ScoreSnapshot[];
}

export function createInitialScoringState(): ScoringState {
  return {
    status: 'UPCOMING',
    scoreA: 0,
    scoreB: 0,
    gamesWonA: 0,
    gamesWonB: 0,
    games: [],
    winnerSide: null,
    history: [],
  };
}

/**
 * BWF rally-point rules: game to 21, win by 2, capped at 30 (at 29-29, 30 wins).
 */
export function isGameWon(scoreA: number, scoreB: number): Side | null {
  if (scoreA === scoreB) return null;
  if (scoreA >= 30 && scoreA > scoreB) return 'A';
  if (scoreB >= 30 && scoreB > scoreA) return 'B';
  if (scoreA >= 21 && scoreA - scoreB >= 2) return 'A';
  if (scoreB >= 21 && scoreB - scoreA >= 2) return 'B';
  return null;
}

export function isMatchReadyToFinish(state: ScoreSnapshot): boolean {
  return state.gamesWonA >= 2 || state.gamesWonB >= 2;
}

function takeSnapshot(state: ScoreSnapshot): ScoreSnapshot {
  return {
    status: state.status,
    scoreA: state.scoreA,
    scoreB: state.scoreB,
    gamesWonA: state.gamesWonA,
    gamesWonB: state.gamesWonB,
    games: state.games.map((g) => ({ ...g })),
    winnerSide: state.winnerSide,
  };
}

export function addPoint(state: ScoringState, side: Side): ScoringState {
  if (state.status === 'FINISHED' || isMatchReadyToFinish(state)) {
    return state;
  }

  const prev = takeSnapshot(state);
  const nextA = state.scoreA + (side === 'A' ? 1 : 0);
  const nextB = state.scoreB + (side === 'B' ? 1 : 0);

  const gameWinner = isGameWon(nextA, nextB);

  if (!gameWinner) {
    return {
      ...state,
      status: 'LIVE',
      scoreA: nextA,
      scoreB: nextB,
      history: [...state.history, prev],
    };
  }

  const completedGame: CompletedGame = {
    gameNumber: state.games.length + 1,
    scoreA: nextA,
    scoreB: nextB,
    winner: gameWinner,
  };

  const nextGames = [...state.games, completedGame];
  const nextGamesWonA = state.gamesWonA + (gameWinner === 'A' ? 1 : 0);
  const nextGamesWonB = state.gamesWonB + (gameWinner === 'B' ? 1 : 0);
  const hasMatchWinner = nextGamesWonA >= 2 || nextGamesWonB >= 2;

  return {
    status: 'LIVE',
    // If match isn't won yet, move into next game at 0-0; otherwise keep final game score visible until "Finish match"
    scoreA: hasMatchWinner ? nextA : 0,
    scoreB: hasMatchWinner ? nextB : 0,
    gamesWonA: nextGamesWonA,
    gamesWonB: nextGamesWonB,
    games: nextGames,
    winnerSide: hasMatchWinner ? gameWinner : null,
    history: [...state.history, prev],
  };
}

export function undoPoint(state: ScoringState): ScoringState {
  if (state.history.length === 0) return state;
  const prev = state.history[state.history.length - 1];
  return {
    ...prev,
    games: prev.games.map((g) => ({ ...g })),
    history: state.history.slice(0, -1),
  };
}

export function finishMatch(
  state: ScoringState,
  explicitWinner?: Side
): ScoringState {
  const prev = takeSnapshot(state);
  const resolvedWinner: Side =
    explicitWinner ??
    state.winnerSide ??
    (state.gamesWonA > state.gamesWonB
      ? 'A'
      : state.gamesWonB > state.gamesWonA
        ? 'B'
        : state.scoreA >= state.scoreB
          ? 'A'
          : 'B');

  return {
    ...state,
    status: 'FINISHED',
    winnerSide: resolvedWinner,
    history: [...state.history, prev],
  };
}
