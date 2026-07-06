/**
 * Public-network access gate.
 *
 * When `CODEPILOT_ACCESS_TOKEN` is set, every `/api/*` request must carry a
 * valid `cp_auth` cookie (its value is the SHA-256 hash of the token). The
 * cookie is issued by `/api/auth/verify` after the user enters the token in
 * `TokenGate`. Page routes are left to render so the gate UI can appear; the
 * API gate is what actually protects data and actions.
 *
 * Runs in the Edge runtime, so it uses Web Crypto (not node:crypto) and never
 * touches the database — the token source is the environment variable only.
 */
import { NextRequest, NextResponse } from 'next/server';

const AUTH_COOKIE = 'cp_auth';

// Ungated API paths: the auth handshake itself and the health probe.
const OPEN_API_PREFIXES = ['/api/auth/', '/api/health'];

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Constant-time-ish string compare (both are fixed-length hex hashes). */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

export async function middleware(request: NextRequest) {
  const token = process.env.CODEPILOT_ACCESS_TOKEN;
  // Auth disabled → pass everything through (desktop / local dev).
  if (!token) return NextResponse.next();

  const { pathname } = request.nextUrl;

  // Only gate API routes; pages render so TokenGate can prompt for the token.
  if (!pathname.startsWith('/api/')) return NextResponse.next();
  if (OPEN_API_PREFIXES.some((p) => pathname === p || pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const cookie = request.cookies.get(AUTH_COOKIE)?.value;
  const expected = await sha256Hex(token);
  if (cookie && safeEqual(cookie, expected)) {
    return NextResponse.next();
  }

  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export const config = {
  // Match all API routes; the handler self-excludes /api/auth and /api/health.
  matcher: ['/api/:path*'],
};
