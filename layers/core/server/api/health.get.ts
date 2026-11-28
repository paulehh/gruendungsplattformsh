import { sql } from 'drizzle-orm'

/** Liveness/readiness probe for Docker and monitoring. No auth, no data. */
export default defineEventHandler(async (event) => {
  try {
    await useDb().execute(sql`select 1`)
    return { status: 'ok', database: 'ok', time: new Date().toISOString() }
  } catch {
    setResponseStatus(event, 503)
    return { status: 'error', database: 'unreachable', time: new Date().toISOString() }
  }
})
