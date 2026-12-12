import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE,
  UMPIRE_COOKIE,
  getUmpireSession,
  isAdminAuthenticated,
  signAdminToken,
  signUmpireToken,
  verifyAdminPassword,
} from '@/lib/auth';
import { findUmpireByNameAndCode } from '@/lib/db';

export async function GET() {
  const [isAdmin, umpire] = await Promise.all([
    isAdminAuthenticated(),
    getUmpireSession(),
  ]);
  return NextResponse.json({ isAdmin, umpire });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    role?: string;
    password?: string;
    name?: string;
    code?: string;
  };

  if (body.role === 'admin') {
    const password = typeof body.password === 'string' ? body.password : '';
    if (!verifyAdminPassword(password)) {
      return NextResponse.json(
        { error: 'Incorrect admin password.' },
        { status: 401 }
      );
    }
    const res = NextResponse.json({ isAdmin: true });
    res.cookies.set(ADMIN_COOKIE, signAdminToken(), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  }

  // Umpire login strictly requires Umpire Name + Unique Code assigned in Admin
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const code = typeof body.code === 'string' ? body.code.trim() : '';

  if (!name || !code) {
    return NextResponse.json(
      { error: 'Both umpire name and unique code are required.' },
      { status: 400 }
    );
  }

  const umpire = findUmpireByNameAndCode(name, code);
  if (!umpire) {
    return NextResponse.json(
      { error: 'Invalid umpire name or unique code.' },
      { status: 401 }
    );
  }

  const session = { umpireId: umpire.id, umpireName: umpire.name };
  const res = NextResponse.json({ umpire: session });
  res.cookies.set(UMPIRE_COOKIE, signUmpireToken(session), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}

export async function DELETE(req: NextRequest) {
  const roleParam = req.nextUrl.searchParams.get('role');
  const res = NextResponse.json({ ok: true });

  if (roleParam === 'admin') {
    res.cookies.delete(ADMIN_COOKIE);
  } else if (roleParam === 'umpire') {
    res.cookies.delete(UMPIRE_COOKIE);
  } else {
    res.cookies.delete(ADMIN_COOKIE);
    res.cookies.delete(UMPIRE_COOKIE);
  }

  return res;
}
