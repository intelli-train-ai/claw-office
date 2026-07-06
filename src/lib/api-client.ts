/**
 * Thin fetch wrapper kept for compatibility with ported client code.
 *
 * The public-network gate now uses an httpOnly `cp_auth` cookie (see
 * `src/middleware.ts` and `src/lib/auth.ts`), which the browser attaches to
 * every same-origin request automatically. So `authFetch` is just `fetch` —
 * no Authorization header to inject. Kept as a named export so components that
 * were written against it don't need to change.
 */
export function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, init);
}
