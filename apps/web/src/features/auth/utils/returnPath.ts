/** The page that sent someone to sign in or up (a protected page or an invitation), or the dashboard. */
export function getReturnPath(state: unknown): string {
  const from = (state as { from?: { pathname?: string; search?: string } } | null)?.from
  return from?.pathname ? from.pathname + (from.search ?? '') : '/dashboard'
}
