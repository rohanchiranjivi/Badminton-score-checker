import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { deleteMatch, getMatchById, updateMatchDetails } from '@/lib/db';
import { isValidCourt, type MatchStatus } from '@/lib/scoring';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const match = await getMatchById(id);
  if (!match) {
    return NextResponse.json({ error: 'Match not found.' }, { status: 404 });
  }
  return NextResponse.json({ match });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as {
    playerAId?: string;
    playerBId?: string;
    umpireId?: string | null;
    court?: string;
    status?: MatchStatus;
  };

  if (body.playerAId && body.playerBId && body.playerAId === body.playerBId) {
    return NextResponse.json(
      { error: 'Player A and Player B must be different.' },
      { status: 400 }
    );
  }
  if (body.court !== undefined && !isValidCourt(body.court)) {
    return NextResponse.json(
      { error: 'Court must be between Court 1 and Court 5.' },
      { status: 400 }
    );
  }

  const updated = await updateMatchDetails(id, body);
  if (!updated) {
    return NextResponse.json({ error: 'Match not found.' }, { status: 404 });
  }

  return NextResponse.json({ match: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const { id } = await context.params;
  await deleteMatch(id);
  return NextResponse.json({ deleted: true });
}
