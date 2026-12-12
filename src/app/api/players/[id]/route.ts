import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { deletePlayer, updatePlayer } from '@/lib/db';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as { name?: string; club?: string };
  if (!body.name?.trim()) {
    return NextResponse.json(
      { error: 'Player name is required.' },
      { status: 400 }
    );
  }

  await updatePlayer(id, body.name, body.club ?? '');
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const { id } = await context.params;
  await deletePlayer(id);
  return NextResponse.json({ deleted: true });
}
