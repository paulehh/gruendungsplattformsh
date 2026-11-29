import { useEnv } from '../env'
import { resolveClientIp } from '../services/client-ip'

/**
 * Sets X-Forwarded-For to exactly one trustworthy client address before any
 * handler runs – Better Auth (rate limits, sessions) and our own rate limits
 * read it from there. See `TRUST_PROXY` in env.ts and docs/betrieb.md.
 */
export default defineEventHandler((event) => {
  const headers = event.node.req.headers
  const ip = resolveClientIp({
    forwardedFor: headers['x-forwarded-for'],
    remoteAddress: event.node.req.socket?.remoteAddress,
    trustProxy: useEnv().TRUST_PROXY,
  })
  if (ip) headers['x-forwarded-for'] = ip
  else delete headers['x-forwarded-for']
})
