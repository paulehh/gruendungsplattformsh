import { randomBytes } from 'node:crypto'
import { useEnv } from '../env'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Security headers for every response plus CSRF protection for the API.
 *
 * Content Security Policy: everything is served from our own origin – no
 * CDNs, no third-party requests (DSGVO). In production inline scripts need
 * the per-request nonce (added to Nuxt's own inline scripts in
 * plugins/csp-nonce.ts) and inline styles are not allowed at all.
 */
export default defineEventHandler((event) => {
  const dev = import.meta.dev
  const nonce = dev ? undefined : randomBytes(16).toString('base64')
  event.context.cspNonce = nonce

  const csp = [
    `default-src 'self'`,
    dev ? `script-src 'self' 'unsafe-inline'` : `script-src 'self' 'nonce-${nonce}'`,
    dev ? `style-src 'self' 'unsafe-inline'` : `style-src 'self'`,
    // KERN UX icons are CSS masks with data: URIs; blob: is for upload previews.
    `img-src 'self' data: blob:`,
    `font-src 'self'`,
    // Vite HMR uses a websocket on another port during development.
    dev ? `connect-src 'self' ws: wss:` : `connect-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ')

  setResponseHeaders(event, {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  })
  if (useEnv().APP_URL.startsWith('https://')) {
    setResponseHeader(event, 'Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }

  // CSRF: state-changing API calls must come from our own origin. Better Auth
  // protects /api/auth itself. Browsers always send Origin on cross-site
  // writes; requests without Origin and Sec-Fetch-Site are not browser-driven.
  const path = event.path
  if (
    !SAFE_METHODS.has(event.method) &&
    path.startsWith('/api/') &&
    !path.startsWith('/api/auth/')
  ) {
    const origin = getRequestHeader(event, 'origin')
    const fetchSite = getRequestHeader(event, 'sec-fetch-site')
    const allowedOrigin = new URL(useEnv().APP_URL).origin
    const requestOrigin = getRequestURL(event, {
      xForwardedHost: true,
      xForwardedProto: true,
    }).origin
    const sameOrigin = origin
      ? origin === allowedOrigin || origin === requestOrigin
      : !fetchSite || fetchSite === 'same-origin' || fetchSite === 'none'
    if (!sameOrigin) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Forbidden',
        data: { code: 'csrf_rejected' },
      })
    }
  }
})
