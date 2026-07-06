import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE, getExpectedTokenHash, isAuthEnabled, verifyToken } from '@/lib/auth';

/**
 * Exchange a plaintext token for an httpOnly `cp_auth` cookie. Ungated so the
 * unlock screen can reach it; a wrong token just gets a 401.
 */
export async function POST(request: NextRequest) {
  try {
    if (!isAuthEnabled()) {
      return NextResponse.json({ valid: true });
    }

    const body = await request.json().catch(() => ({}));
    const { token } = body as { token?: unknown };

    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Missing token' }, { status: 400 });
    }

    if (!verifyToken(token)) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const res = NextResponse.json({ valid: true });
    res.cookies.set({
      name: AUTH_COOKIE,
      value: getExpectedTokenHash()!,
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      // 30 days; the cookie only holds the token hash, never the token itself.
      maxAge: 60 * 60 * 24 * 30,
      secure: process.env.NODE_ENV === 'production',
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Failed to verify token' }, { status: 500 });
  }
}
