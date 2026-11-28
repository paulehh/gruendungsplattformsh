import { parseCredentials, withClient } from './lib/db'
import { migrateDatabase } from './lib/migrate'
import { seedDatabase } from './lib/seed'

/**
 * Creates a fresh, migrated and seeded database for the end-to-end tests:
 * `<name>_e2e` next to the development database. Prints the two connection
 * strings as JSON so the Playwright config can start the app against it.
 */
function e2eUrl(envName: 'DATABASE_URL' | 'DATABASE_ADMIN_URL'): string {
  const base = process.env[envName]
  if (!base) throw new Error(`${envName} is not set (see .env.example)`)
  const url = new URL(base)
  // Idempotent: the Playwright web server already runs with the e2e URLs.
  if (!url.pathname.endsWith('_e2e')) url.pathname = `${url.pathname}_e2e`
  return url.toString()
}

/** Connection to the server's maintenance database – needed to drop and create the e2e database. */
function maintenanceUrl(): string {
  const url = new URL(adminUrl)
  url.pathname = '/postgres'
  return url.toString()
}

const adminUrl = e2eUrl('DATABASE_ADMIN_URL')
const appUrl = e2eUrl('DATABASE_URL')
const { database } = parseCredentials(adminUrl)

if (!process.argv.includes('--print')) {
  await withClient(maintenanceUrl(), async (client) => {
    await client.query(`drop database if exists ${client.escapeIdentifier(database)} with (force)`)
    await client.query(`create database ${client.escapeIdentifier(database)}`)
  })
  await migrateDatabase({ adminUrl, appUrl })
  await seedDatabase({ adminUrl })
}
console.log(JSON.stringify({ adminUrl, appUrl }))
