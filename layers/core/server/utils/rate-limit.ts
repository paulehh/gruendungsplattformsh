/**
 * Fixed-window rate limiter, in memory. Good enough for a single app
 * instance; move the counters to PostgreSQL before scaling out (see BACKLOG).
 */
const buckets = new Map<string, { count: number; resetAt: number }>()

export function assertRateLimit(key: string, limit: number, windowMs = 60_000): void {
  const now = Date.now()
  if (buckets.size > 10_000) {
    for (const [k, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(k)
  }
  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return
  }
  bucket.count += 1
  if (bucket.count > limit) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      data: { code: 'rate_limited', retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) },
    })
  }
}
