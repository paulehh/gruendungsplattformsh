import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { createDatabase, createPool } from '../layers/core/server/db/client'
import { platformOperator, user } from '../layers/core/server/db/schema'
import { createUserWithPassword, findUserByEmail } from '../layers/core/server/services/users'
import { platformAuditLog } from '../layers/platform/server/db/schema'
import { adminUrl } from './lib/db'

/**
 * Grants or revokes the platform operation (I8, ADR 0024). Runs only on the
 * server as database owner – the web application cannot make anybody an
 * operator. The person needs an account (accepted invitation); the first
 * operator of a fresh installation gets one with `--create`.
 *
 *   pnpm platform:operator list
 *   pnpm platform:operator add <email> [--create "<name>"]
 *   pnpm platform:operator remove <email>
 */
const [command, rawEmail] = process.argv.slice(2)
const usage =
  'Usage: pnpm platform:operator list | add <email> [--create "<name>"] | remove <email>'

const pool = createPool(adminUrl(), 1)
const db = createDatabase(pool)

/** A long random initial password; the person changes it on /plattform. */
function randomPassword(): string {
  return randomBytes(24).toString('base64url')
}

try {
  if (command === 'list') {
    const rows = await db
      .select({ email: user.email, name: user.name, since: platformOperator.createdAt })
      .from(platformOperator)
      .innerJoin(user, eq(user.id, platformOperator.userId))
      .orderBy(user.email)
    if (!rows.length) console.log('No platform operators.')
    for (const row of rows) {
      console.log(`${row.email}\t${row.name}\tsince ${row.since.toISOString().slice(0, 10)}`)
    }
  } else if ((command === 'add' || command === 'remove') && rawEmail) {
    let person = await findUserByEmail(db, rawEmail)
    if (command === 'add') {
      const createIndex = process.argv.indexOf('--create')
      if (!person && createIndex > 0) {
        const name = process.argv[createIndex + 1]?.trim()
        if (!name) throw new Error('--create needs a name')
        const password = randomPassword()
        person = await createUserWithPassword(db, { email: rawEmail, name, password })
        // Printed once to the terminal of the person running this command (not
        // to the application logs): without SMTP there is no other way in.
        console.log('Account created. Initial password (shown only now):')
        console.log(`  ${password}`)
        console.log('Sign in with it and change it right away on /plattform (section "Passwort").')
      }
      if (!person) throw new Error('No account with this e-mail address (use --create "<name>").')
      await db.transaction(async (tx) => {
        const inserted = await tx
          .insert(platformOperator)
          .values({ userId: person!.id })
          .onConflictDoNothing()
          .returning()
        if (inserted.length) {
          await tx.insert(platformAuditLog).values({
            actorId: null,
            action: 'platform.operator.granted',
            targetOrganizationId: null,
            meta: { userId: person!.id },
          })
        }
      })
      console.log(
        `${person.email} operates the platform. Sign in, set up two-factor sign-in, open /plattform.`,
      )
    } else {
      if (!person) throw new Error('No account with this e-mail address.')
      await db.transaction(async (tx) => {
        const removed = await tx
          .delete(platformOperator)
          .where(eq(platformOperator.userId, person!.id))
          .returning()
        if (removed.length) {
          await tx.insert(platformAuditLog).values({
            actorId: null,
            action: 'platform.operator.revoked',
            targetOrganizationId: null,
            meta: { userId: person!.id },
          })
        }
      })
      console.log(`${person.email} no longer operates the platform.`)
    }
  } else {
    console.log(usage)
    process.exitCode = 1
  }
} finally {
  await pool.end()
}
