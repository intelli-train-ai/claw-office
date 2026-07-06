/**
 * Token auth for public-network deployments.
 *
 * Enforcement model (adapted for the CodePilot Next base):
 *  - The token is configured via the `CODEPILOT_ACCESS_TOKEN` environment
 *    variable. When unset, auth is disabled (normal desktop / local use).
 *  - `src/middleware.ts` gates every `/api/*` request (except `/api/auth/*`
 *    and `/api/health`) by comparing an httpOnly `cp_auth` cookie against the
 *    expected token hash. The browser attaches the cookie automatically, so no
 *    client fetch has to be modified.
 *  - `/api/auth/verify` sets the cookie once the user enters the right token;
 *    `TokenGate` renders the unlock screen until then.
 *
 * These helpers run in the Node.js runtime (route handlers). The middleware
 * does its own Web Crypto hashing so it stays Edge-compatible.
 */
import crypto from 'crypto';

/** Cookie that carries the authenticated token hash. */
export const AUTH_COOKIE = 'cp_auth';

export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * Expected token hash from `CODEPILOT_ACCESS_TOKEN`, or null when auth is
 * disabled (no token configured).
 */
export function getExpectedTokenHash(): string | null {
  const envToken = process.env.CODEPILOT_ACCESS_TOKEN;
  return envToken ? sha256(envToken) : null;
}

/** Whether token auth is enabled (a token is configured). */
export function isAuthEnabled(): boolean {
  return getExpectedTokenHash() !== null;
}

/**
 * Verify a plaintext token against the expected hash using constant-time
 * comparison to avoid timing leaks.
 */
export function verifyToken(plainToken: string): boolean {
  const expected = getExpectedTokenHash();
  if (!expected) return false;
  const inputHash = sha256(plainToken);
  try {
    return crypto.timingSafeEqual(
      Buffer.from(inputHash, 'hex'),
      Buffer.from(expected, 'hex'),
    );
  } catch {
    return false;
  }
}

/** Whether a request's `cp_auth` cookie value is the valid token hash. */
export function isCookieAuthenticated(cookieValue: string | undefined): boolean {
  const expected = getExpectedTokenHash();
  if (!expected) return true; // auth disabled → always allowed
  if (!cookieValue) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(cookieValue, 'hex'),
      Buffer.from(expected, 'hex'),
    );
  } catch {
    return false;
  }
}

/**
 * Per-route auth guard — kept as a pass-through for compatibility.
 *
 * Enforcement now lives in `src/middleware.ts`, which gates every `/api/*`
 * request via the `cp_auth` cookie before the handler runs. Route handlers that
 * still call `requireAuth(request)` therefore need no changes: this returns
 * `null` (allow) and the middleware has already rejected unauthenticated calls.
 */
export function requireAuth(_request: unknown): null {
  return null;
}
