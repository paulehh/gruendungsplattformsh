import { adminUrl, parseCredentials, withClient } from './lib/db'

// Drops all application data. Refuses to run against anything that does not
// look like a local database unless explicitly confirmed.
const url = adminUrl()
const host = new URL(url).hostname
if (
  !['localhost', '127.0.0.1', 'postgres'].includes(host) &&
  process.env.DB_RESET_CONFIRM !== 'yes'
) {
  throw new Error(
    `Refusing to reset database on host "${host}". Set DB_RESET_CONFIRM=yes to override.`,
  )
}

await withClient(url, async (client) => {
  await client.query('drop schema if exists public cascade')
  await client.query('drop schema if exists drizzle cascade')
  await client.query('create schema public')
})
console.log(`[db] reset ${parseCredentials(url).database}`)
