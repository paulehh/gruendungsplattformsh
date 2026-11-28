import { parseCredentials, withClient } from '../scripts/lib/db'
import { migrateDatabase } from '../scripts/lib/migrate'
import { seedDatabase } from '../scripts/lib/seed'
import { testAdminUrl, testAppUrl } from './helpers/db'

/** Creates a fresh, migrated and seeded test database before the run. */
export default async function setup() {
  const adminUrl = testAdminUrl()
  const { database } = parseCredentials(adminUrl)
  if (!database.endsWith('_test')) throw new Error('Refusing to reset a non-test database')

  const maintenanceUrl = new URL(process.env.DATABASE_ADMIN_URL!)
  await withClient(maintenanceUrl.toString(), async (client) => {
    await client.query(`drop database if exists ${client.escapeIdentifier(database)} with (force)`)
    await client.query(`create database ${client.escapeIdentifier(database)}`)
  })
  await migrateDatabase({ adminUrl, appUrl: testAppUrl() })
  await seedDatabase({ adminUrl })
}
