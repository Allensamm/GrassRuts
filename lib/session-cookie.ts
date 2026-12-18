/**
 * Supabase keeps the session in a cookie named `sb-<project>-auth-token`,
 * split into `.0`, `.1`… when large. Its presence only hints that someone is
 * signed in (it may have expired); the server still checks every request that
 * needs an account. The PKCE `-code-verifier` cookie is not a session.
 */
export const SESSION_COOKIE = /(?:^|;\s*)sb-[^=;\s]+-auth-token(?:\.\d+)?=/

export function hasSessionCookie(cookieHeader: string) {
  return SESSION_COOKIE.test(cookieHeader)
}
