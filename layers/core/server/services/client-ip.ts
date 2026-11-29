/**
 * The address of the client for rate limits and the session list.
 *
 * Without a proxy only the address of the connection counts – a client could
 * otherwise send any X-Forwarded-For and get a fresh rate-limit bucket per
 * request. Behind a trusted proxy the last entry of X-Forwarded-For is the
 * address the proxy saw (entries further left come from the client and are
 * ignored). Explicit imports only.
 */
export function resolveClientIp(input: {
  forwardedFor: string | string[] | undefined
  remoteAddress: string | undefined
  trustProxy: boolean
}): string | null {
  const direct = normalize(input.remoteAddress)
  if (!input.trustProxy) return direct
  const header = Array.isArray(input.forwardedFor)
    ? input.forwardedFor.join(',')
    : (input.forwardedFor ?? '')
  const last = header
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .at(-1)
  return normalize(last) ?? direct
}

/** `::ffff:192.0.2.1` → `192.0.2.1`; anything that is no address → `null`. */
function normalize(value: string | undefined): string | null {
  if (!value) return null
  const address = value.startsWith('::ffff:') ? value.slice(7) : value
  return /^[0-9a-f:.]+$/i.test(address) && address.length <= 45 ? address : null
}
