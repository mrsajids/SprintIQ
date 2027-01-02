/** The token from an emailed link, which comes after # so that it isn't sent to servers or logged. */
export function getLinkToken(hash: string): string {
  return new URLSearchParams(hash.slice(1)).get('token') ?? ''
}
