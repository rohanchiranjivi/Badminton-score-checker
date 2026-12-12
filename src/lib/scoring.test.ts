import { describe, expect, it } from 'vitest';
import {
  addPoint,
  createInitialScoringState,
  finishMatch,
  isGameWon,
  isMatchReadyToFinish,
  undoPoint,
} from './scoring';

function scoreMany(
  state: ReturnType<typeof createInitialScoringState>,
  side: 'A' | 'B',
  count: number
) {
  let s = state;
  for (let i = 0; i < count; i++) s = addPoint(s, side);
  return s;
}

describe('Badminton Scoring Rules (21-pt, win by 2, max 30, best of 3)', () => {
  it('enforces 20-20 win by 2 and 29-29 max 30 cap', () => {
    expect(isGameWon(20, 20)).toBeNull();
    expect(isGameWon(21, 20)).toBeNull();
    expect(isGameWon(22, 20)).toBe('A');
    expect(isGameWon(29, 29)).toBeNull();
    expect(isGameWon(30, 29)).toBe('A');
    expect(isGameWon(29, 30)).toBe('B');
  });

  it('plays best of 3 games, tracks games won, and supports unlimited undo', () => {
    let state = createInitialScoringState();
    // Game 1 -> 21-19 for A
    state = scoreMany(state, 'A', 19);
    state = scoreMany(state, 'B', 19);
    state = addPoint(state, 'A'); // 20-19
    state = addPoint(state, 'A'); // 21-19 -> Game 1 won!

    expect(state.gamesWonA).toBe(1);
    expect(state.games).toHaveLength(1);
    expect(state.scoreA).toBe(0);
    expect(state.scoreB).toBe(0);

    // Undo across Game 1 boundary back to 20-19
    state = undoPoint(state);
    expect(state.gamesWonA).toBe(0);
    expect(state.scoreA).toBe(20);
    expect(state.scoreB).toBe(19);

    // Re-win Game 1 and win Game 2 (30-29) -> Match ready to finish (2-0)
    state = addPoint(state, 'A');
    for (let i = 0; i < 29; i++) {
      state = addPoint(state, 'A');
      state = addPoint(state, 'B');
    }
    state = addPoint(state, 'A'); // 30-29

    expect(state.gamesWonA).toBe(2);
    expect(isMatchReadyToFinish(state)).toBe(true);
    expect(state.winnerSide).toBe('A');

    // Finish match saves final status
    state = finishMatch(state);
    expect(state.status).toBe('FINISHED');
    expect(state.winnerSide).toBe('A');
  });
});
