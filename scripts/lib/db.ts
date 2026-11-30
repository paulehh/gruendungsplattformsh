import 'dotenv/config'
import pg from 'pg'

/** Connection settings for maintenance scripts (owner role, bypasses RLS). */
export function adminUrl(): string {
  const url = process.env.DATABASE_ADMIN_URL
  if (!url) throw new Error('DATABASE_ADMIN_URL is not set (see .env.example)')
  return url
}

export function appUrl(): string {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set (see .env.example)')
  return url
}

export function parseCredentials(url: string) {
  // Never echo the URL: it contains the password (it would end up in the logs).
  if (!URL.canParse(url)) {
    throw new Error(
      'A database URL is not a valid URL. Passwords must not contain "/", "+", "=", "@" or ":" – generate them with: openssl rand -hex 32',
    )
  }
  const parsed = new URL(url)
  return {
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, ''),
  }
}

export async function withClient<T>(
  url: string,
  fn: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    return await fn(client)
  } finally {
    await client.end()
  }
}
