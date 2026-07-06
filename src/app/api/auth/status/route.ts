import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE, isAuthEnabled, isCookieAuthenticated } from '@/lib/auth';

/**
 * Report whether the public-network gate is enabled and whether this browser
 * already holds a valid `cp_auth` cookie. Ungated (needed to render TokenGate).
 */
export async function GET(request: NextRequest) {
  try {
    const enabled = isAuthEnabled();
    const cookie = request.cookies.get(AUTH_COOKIE)?.value;
    const authenticated = !enabled || isCookieAuthenticated(cookie);
    return NextResponse.json({ enabled, authenticated });
  } catch {
    return NextResponse.json({ error: 'Failed to check auth status' }, { status: 500 });
  }
}
