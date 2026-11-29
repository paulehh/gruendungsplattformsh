import { and, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { withTenant, withUser } from '../../server/db/client'
import { membership, organization, user } from '../../server/db/schema'
import {
  canSwitchTo,
  getAccount,
  listOwnOrganizations,
  updateAccount,
} from '../../server/services/account'
import { buildContext } from '../../server/services/context'

/**
 * Own account and organization switch (I4, I7) against a real PostgreSQL with
 * the runtime role.
 */
const app = connectAsApp()
const owner = connectAsOwner()

let nordId: string
let suedId: string
let janaId: string
let lenaId: string

beforeAll(async () => {
  const orgs = await owner.db.select().from(organization)
  nordId = orgs.find((org) => org.slug === 'nordstadt')!.id
  suedId = orgs.find((org) => org.slug === 'suedhafen')!.id
  const people = await owner.db.select().from(user)
  janaId = people.find((person) => person.email === 'jana@verbund.example')!.id
  lenaId = people.find((person) => person.email === 'team@nordstadt.example')!.id
})

afterAll(async () => {
  await owner.db
    .update(membership)
    .set({ status: 'active' })
    .where(and(eq(membership.userId, janaId), eq(membership.organizationId, suedId)))
  await owner.db.update(user).set({ name: 'Lena Hoffmann' }).where(eq(user.id, lenaId))
  await app.close()
  await owner.close()
})

describe('organizations of a person (I7)', () => {
  it('lists the active memberships of the person in the transaction – with names', async () => {
    const own = await withUser(app.db, janaId, listOwnOrganizations)
    expect(own.map((org) => org.name)).toEqual([
      'Gründungszentrum Nordstadt',
      'Startup Service Südhafen',
    ])
    expect(own.every((org) => org.role === 'founder')).toBe(true)
    // Inside a tenant transaction the same: still only this person.
    const inTenant = await withTenant(app.db, { organizationId: nordId, userId: lenaId }, (tx) =>
      listOwnOrganizations(tx),
    )
    expect(inTenant.map((org) => org.id)).toEqual([nordId])
  })

  it('answers nothing without a person in the transaction', async () => {
    const rows = await app.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', '', true)`)
      return listOwnOrganizations(tx)
    })
    expect(rows).toEqual([])
  })

  it('allows switching only into organizations with an active membership', async () => {
    expect(await canSwitchTo(app.db, janaId, suedId)).toBe(true)
    expect(await canSwitchTo(app.db, lenaId, suedId)).toBe(false)

    await owner.db
      .update(membership)
      .set({ status: 'deactivated' })
      .where(and(eq(membership.userId, janaId), eq(membership.organizationId, suedId)))
    expect(await canSwitchTo(app.db, janaId, suedId)).toBe(false)
    expect((await withUser(app.db, janaId, listOwnOrganizations)).map((org) => org.id)).toEqual([
      nordId,
    ])
    // The preference cookie cannot force the deactivated organization either.
    const [jana] = await owner.db.select().from(user).where(eq(user.id, janaId))
    const ctx = await buildContext(app.db, modules, jana!, suedId)
    expect(ctx !== 'no_membership' && ctx.organization.id).toBe(nordId)
  })

  it('the runtime role cannot read foreign organization names directly', async () => {
    const rows = await withUser(app.db, janaId, (tx) => tx.select().from(organization))
    expect(rows).toEqual([])
  })
})

describe('own account (I4)', () => {
  it('shows name, e-mail and whether a password exists; changes the name', async () => {
    const [lena] = await owner.db.select().from(user).where(eq(user.id, lenaId))
    const ctx = await buildContext(app.db, modules, lena!, nordId)
    if (ctx === 'no_membership') throw new Error('no membership')
    expect(await getAccount(app.db, ctx)).toEqual({
      name: 'Lena Hoffmann',
      email: 'team@nordstadt.example',
      hasPassword: true,
      twoFactorEnabled: false,
    })
    expect((await updateAccount(app.db, ctx, { name: 'Lena H.' })).name).toBe('Lena H.')
  })
})
