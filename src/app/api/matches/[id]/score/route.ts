import { NextRequest, NextResponse } from 'next/server';
import { canScoreMatch } from '@/lib/auth';
import { getMatchById, saveMatchScoringState } from '@/lib/db';
import {
  addPoint,
  finishMatch,
  undoPoint,
  type ScoringState,
  type Side,
} from '@/lib/scoring';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await canScoreMatch())) {
    return NextResponse.json(
      { error: 'Umpire or Admin login required.' },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const match = getMatchById(id);
  if (!match) {
    return NextResponse.json({ error: 'Match not found.' }, { status: 404 });
  }

  const body = (await req.json()) as {
    action?: 'POINT_A' | 'POINT_B' | 'UNDO' | 'FINISH';
    winnerSide?: Side;
  };

  const current: ScoringState = {
    status: match.status,
    scoreA: match.scoreA,
    scoreB: match.scoreB,
    gamesWonA: match.gamesWonA,
    gamesWonB: match.gamesWonB,
    games: match.games,
    winnerSide: match.winnerSide,
    history: match.history,
  };

  let next: ScoringState;
  switch (body.action) {
    case 'POINT_A':
      next = addPoint(current, 'A');
      break;
    case 'POINT_B':
      next = addPoint(current, 'B');
      break;
    case 'UNDO':
      next = undoPoint(current);
      break;
    case 'FINISH':
      next = finishMatch(current, body.winnerSide);
      break;
    default:
      return NextResponse.json({ error: 'Invalid scoring action.' }, { status: 400 });
  }

  const updated = saveMatchScoringState(id, next);
  return NextResponse.json({ match: updated });
}
