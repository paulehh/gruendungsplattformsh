import { eq, inArray, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { aiConversation, aiMessage } from '../../../assistant/server/db/schema'
import { auditLog, organization, session, user } from '../../../core/server/db/schema'
import { ageRules, runRetentionPurge } from '../../server/services/retention'

/**
 * Automatic deletion (M3) against a real PostgreSQL with the runtime role.
 * The run uses a reference date in 2001 and marker rows from the 1990s, so it
 * only ever reaches the markers – never the shared seed data.
 */
const app = connectAsApp()
const owner = connectAsOwner()

const NOW = new Date('2001-01-01T00:00:00.000Z')
const OLD = new Date('1990-06-01T00:00:00.000Z')
// Younger than every period counted back from NOW (the shortest is 30 days).
const RECENT = new Date('2000-12-20T00:00:00.000Z')
const MARK = 'test.retention'

let orgIds: { nord: string; sued: string }
let lenaId: string

async function orgId(slug: string) {
  const [row] = await owner.db.select().from(organization).where(eq(organization.slug, slug))
  return row!.id
}

beforeAll(async () => {
  orgIds = { nord: await orgId('nordstadt'), sued: await orgId('suedhafen') }
  const [lena] = await owner.db.select().from(user).where(eq(user.email, 'team@nordstadt.example'))
  lenaId = lena!.id

  await owner.db.insert(auditLog).values([
    { organizationId: orgIds.nord, action: `${MARK}.old`, createdAt: OLD },
    { organizationId: orgIds.sued, action: `${MARK}.old`, createdAt: OLD },
    { organizationId: orgIds.nord, action: `${MARK}.recent`, createdAt: RECENT },
  ])
  await owner.db.insert(session).values([
    { userId: lenaId, token: `${MARK}.old`, expiresAt: OLD },
    { userId: lenaId, token: `${MARK}.recent`, expiresAt: RECENT },
  ])
  const [conversation] = await owner.db
    .insert(aiConversation)
    .values({
      organizationId: orgIds.nord,
      userId: lenaId,
      title: MARK,
      createdAt: OLD,
      updatedAt: OLD,
    })
    .returning()
  await owner.db.insert(aiMessage).values({
    organizationId: orgIds.nord,
    conversationId: conversation!.id,
    role: 'user',
    content: MARK,
    createdAt: OLD,
  })
})

afterAll(async () => {
  await owner.db.delete(auditLog).where(like(auditLog.action, `${MARK}.%`))
  await owner.db.delete(session).where(like(session.token, `${MARK}.%`))
  await owner.db.delete(aiConversation).where(eq(aiConversation.title, MARK))
  await app.close()
  await owner.close()
})

describe('retention purge', () => {
  it('knows the tables with automatic deletion', () => {
    expect(ageRules(modules).map((entry) => entry.table)).toEqual(
      expect.arrayContaining(['audit_log', 'ai_audit_log', 'ai_conversation', 'session']),
    )
  })

  it('deletes what is past its period – in every organization – and keeps the rest', async () => {
    const result = await runRetentionPurge({ db: app.db, modules, now: NOW })
    expect(result.organizations).toBeGreaterThanOrEqual(2)
    expect(result.deleted).toMatchObject({ audit_log: 2, session: 1, ai_conversation: 1 })

    const audit = await owner.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(like(auditLog.action, `${MARK}.%`))
    expect(audit.map((row) => row.action)).toEqual([`${MARK}.recent`])
    const sessions = await owner.db
      .select({ token: session.token })
      .from(session)
      .where(inArray(session.token, [`${MARK}.old`, `${MARK}.recent`]))
    expect(sessions.map((row) => row.token)).toEqual([`${MARK}.recent`])
    // Messages go with their conversation.
    const messages = await owner.db.select().from(aiMessage).where(eq(aiMessage.content, MARK))
    expect(messages).toEqual([])
  })

  it('reaches nothing else of the seed data', async () => {
    const result = await runRetentionPurge({ db: app.db, modules, now: NOW })
    expect(result.deleted).toEqual({})
  })
})
