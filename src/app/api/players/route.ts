import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { addPlayer, getTournamentOverview } from '@/lib/db';

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const body = (await req.json()) as {
    tournamentId?: string;
    name?: string;
    club?: string;
  };
  if (!body.name?.trim()) {
    return NextResponse.json(
      { error: 'Player name is required.' },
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

  const player = await addPlayer(tournamentId, body.name, body.club ?? '');
  return NextResponse.json({ player }, { status: 201 });
}
