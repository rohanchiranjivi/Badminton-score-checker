import { NextResponse } from 'next/server';
import { metric } from '@vercel/functions';
import { isAdminAuthenticated } from '@/lib/auth';
import { createMatch, getTournamentOverview } from '@/lib/db';
import { isValidCourt } from '@/lib/scoring';

export async function GET() {
  const [isAdmin, data] = await Promise.all([
    isAdminAuthenticated(),
    getTournamentOverview(),
  ]);
  return NextResponse.json({
    tournament: data.tournament,
    players: data.players,
    umpires: isAdmin
      ? data.umpires
      : data.umpires.map((u) => ({
          id: u.id,
          tournamentId: u.tournamentId,
          name: u.name,
        })),
    matches: data.matches.map((m) => ({
      id: m.id,
      playerAId: m.playerAId,
      playerBId: m.playerBId,
      playerAName: m.playerAName,
      playerBName: m.playerBName,
      playerAClub: m.playerAClub,
      playerBClub: m.playerBClub,
      umpireId: m.umpireId,
      umpireName: m.umpireName,
      court: m.court,
      status: m.status,
      scoreA: m.scoreA,
      scoreB: m.scoreB,
      gamesWonA: m.gamesWonA,
      gamesWonB: m.gamesWonB,
      games: m.games,
      winnerSide: m.winnerSide,
      winnerName: m.winnerName,
      updatedAt: m.updatedAt,
    })),
  });
}

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const body = (await req.json()) as {
    tournamentId?: string;
    playerAId?: string;
    playerBId?: string;
    umpireId?: string | null;
    court?: string;
  };

  if (!body.playerAId || !body.playerBId) {
    return NextResponse.json(
      { error: 'Both Player A and Player B are required.' },
      { status: 400 }
    );
  }
  if (body.playerAId === body.playerBId) {
    return NextResponse.json(
      { error: 'Player A and Player B must be different.' },
      { status: 400 }
    );
  }

  const court = body.court ?? 'Court 1';
  if (!isValidCourt(court)) {
    return NextResponse.json(
      { error: 'Court must be between Court 1 and Court 5.' },
      { status: 400 }
    );
  }

  const tournamentId =
    body.tournamentId ?? (await getTournamentOverview()).tournament?.id;
  if (!tournamentId) {
    return NextResponse.json(
      { error: 'Create a tournament first.' },
      { status: 400 }
    );
  }

  const id = await createMatch({
    tournamentId,
    playerAId: body.playerAId,
    playerBId: body.playerBId,
    umpireId: body.umpireId ?? null,
    court,
  });

  metric('matches.created', 1, { outcome: 'success' });
  return NextResponse.json({ id }, { status: 201 });
}
