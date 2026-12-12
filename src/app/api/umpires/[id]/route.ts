import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { deleteUmpire, updateUmpire } from '@/lib/db';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await req.json()) as { name?: string; accessCode?: string };
  if (!body.name?.trim()) {
    return NextResponse.json(
      { error: 'Umpire name is required.' },
      { status: 400 }
    );
  }

  try {
    const updated = await updateUmpire(id, body.name, body.accessCode);
    if (!updated) {
      return NextResponse.json({ error: 'Umpire not found.' }, { status: 404 });
    }
    return NextResponse.json({ umpire: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not update umpire.' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Admin login required.' }, { status: 401 });
  }

  const { id } = await context.params;
  await deleteUmpire(id);
  return NextResponse.json({ deleted: true });
}
