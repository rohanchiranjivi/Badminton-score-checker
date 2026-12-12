import { NextResponse } from 'next/server';
import { metric } from '@vercel/functions';
import { isAdminAuthenticated } from '@/lib/auth';
import { createTournament, getTournamentOverview } from '@/lib/db';

export async function GET() {
  return NextResponse.json(await getTournamentOverview());
}

export async function POST(req: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const body = (await req.json()) as { name?: string; venue?: string };
  if (!body.name?.trim()) {
    return NextResponse.json(
      { error: 'Tournament name is required.' },
      { status: 400 }
    );
  }

  const tournament = await createTournament(body.name, body.venue ?? '');
  metric('tournaments.created', 1, { outcome: 'success' });
  return NextResponse.json({ tournament }, { status: 201 });
}
