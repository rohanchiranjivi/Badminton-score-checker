import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { addUmpire, getTournamentOverview } from '@/lib/db';

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const body = (await req.json()) as {
    tournamentId?: string;
    name?: string;
    accessCode?: string;
  };

  if (!body.name?.trim()) {
    return NextResponse.json(
      { error: 'Umpire name is required.' },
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

  try {
    const umpire = await addUmpire(tournamentId, body.name, body.accessCode);
    return NextResponse.json({ umpire }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not create umpire.' },
      { status: 400 }
    );
  }
}
