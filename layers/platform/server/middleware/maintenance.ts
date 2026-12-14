import { isMaintenance } from '../services/migration'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Maintenance mode (M14): nothing changes while the platform moves – every
 * writing API call answers 503 `maintenance`, live editing (WebSocket) too.
 * Reading, signing in and out and the platform area stay open, so operators
 * can export the data and switch the mode off again.
 */
export default defineEventHandler(async (event) => {
  const path = event.path
  if (!path.startsWith('/api/')) return
  const upgrade = getRequestHeader(event, 'upgrade')?.toLowerCase() === 'websocket'
  if (SAFE_METHODS.has(event.method) && !upgrade) return
  if (path.startsWith('/api/platform/') || path.startsWith('/api/auth/')) return
  if (!(await isMaintenance(useDb()))) return
  throw createError({
    statusCode: 503,
    statusMessage: 'Service Unavailable',
    data: { code: 'maintenance' },
  })
})
