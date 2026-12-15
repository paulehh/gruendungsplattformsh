import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../server/db/client'
import { withTenant } from '../../server/db/client'
import { link, membership, organization, task, team, user } from '../../server/db/schema'
import type { RequestContext } from '../../server/services/context'
import { buildContext } from '../../server/services/context'
import { addTeamLink, listTeamLinks, removeTeamLink } from '../../server/services/links'
import {
  addTaskLink,
  createTask,
  deleteTask,
  listTasks,
  removeTaskLink,
} from '../../server/services/tasks'
import { ForbiddenError } from '../../shared/policy'

/**
 * Links to files (N1) against a real PostgreSQL with the runtime role:
 * rights follow the team or task, founders remove only their own links,
 * links go with their object and never cross organizations.
 */
const app = connectAsApp()
const owner = connectAsOwner()

interface Fixture {
  orgId: string
  teamIds: Record<string, string>
  users: Record<string, { id: string; name: string; email: string }>
}
let nord: Fixture
let sued: Fixture

async function loadFixture(slug: string): Promise<Fixture> {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, slug))
  const teams = await owner.db.select().from(team).where(eq(team.organizationId, org!.id))
  const members = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(eq(membership.organizationId, org!.id))
  return {
    orgId: org!.id,
    teamIds: Object.fromEntries(teams.map((t) => [t.name, t.id])),
    users: Object.fromEntries(members.map((m) => [m.email.split('@')[0]!, m])),
  }
}

async function contextFor(fixture: Fixture, key: string): Promise<RequestContext> {
  const result = await buildContext(app.db, modules, fixture.users[key]!, fixture.orgId)
  if (result === 'no_membership') throw new Error(`no membership for ${key}`)
  return result
}

function as<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) {
  return withTenant(app.db, ctx.scope, fn)
}

async function seededTask(title: string) {
  const [row] = await owner.db.select().from(task).where(eq(task.title, title))
  return row!
}

const input = { title: 'Pitch-Deck', url: 'https://cloud.nordstadt.example/s/pitch' }

let advisor: RequestContext
let lena: RequestContext
let sophie: RequestContext
let suedAdvisor: RequestContext
const created: string[] = []

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  advisor = await contextFor(nord, 'beratung')
  lena = await contextFor(nord, 'team')
  sophie = await contextFor(nord, 'team2')
  suedAdvisor = await contextFor(sued, 'beratung')
})

afterAll(async () => {
  for (const id of created) await owner.db.delete(link).where(eq(link.id, id))
  await app.close()
  await owner.close()
})

describe('row level security on links', () => {
  it('shows nothing without an organization context', async () => {
    expect(await app.db.select().from(link)).toHaveLength(0)
  })

  it('confines links to the organization in context', async () => {
    const rows = await withTenant(app.db, { organizationId: nord.orgId }, (tx) =>
      tx.select().from(link),
    )
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.organizationId === nord.orgId)).toBe(true)
  })

  it('stores only https addresses on exactly one object', async () => {
    const solarsense = nord.teamIds.SolarSense!
    const base = { organizationId: nord.orgId, title: 'x' }
    await expect(
      owner.db.insert(link).values({ ...base, teamId: solarsense, url: 'http://x.example/' }),
    ).rejects.toThrow()
    await expect(
      owner.db.insert(link).values({ ...base, url: 'https://x.example/' }),
    ).rejects.toThrow()
  })
})

describe('links on teams', () => {
  it('lets the advisory team add links that the team reads but cannot change', async () => {
    const solarsense = nord.teamIds.SolarSense!
    const added = await as(advisor, (tx) => addTeamLink(tx, advisor, solarsense, input))
    created.push(added.id)
    expect(added).toMatchObject({ ...input, removable: true })

    const seen = await as(lena, (tx) => listTeamLinks(tx, lena, solarsense))
    expect(seen.find((row) => row.id === added.id)).toMatchObject({ ...input, removable: false })
    expect(seen.map((row) => row.title)).toContain('Gemeinsamer Ordner in der Nextcloud')

    await expect(as(lena, (tx) => addTeamLink(tx, lena, solarsense, input))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(
      as(lena, (tx) => removeTeamLink(tx, lena, solarsense, added.id)),
    ).rejects.toBeInstanceOf(ForbiddenError)

    await as(advisor, (tx) => removeTeamLink(tx, advisor, solarsense, added.id))
    await expect(
      as(advisor, (tx) => removeTeamLink(tx, advisor, solarsense, added.id)),
    ).rejects.toMatchObject({ code: 'link_not_found' })
  })

  it('refuses other teams (403) and other organizations (404)', async () => {
    const solarsense = nord.teamIds.SolarSense!
    await expect(as(sophie, (tx) => listTeamLinks(tx, sophie, solarsense))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(
      as(suedAdvisor, (tx) => listTeamLinks(tx, suedAdvisor, solarsense)),
    ).rejects.toMatchObject({ code: 'team_not_found' })
    await expect(
      as(suedAdvisor, (tx) => addTeamLink(tx, suedAdvisor, solarsense, input)),
    ).rejects.toMatchObject({ code: 'team_not_found' })
  })

  it('does not remove a link through another team', async () => {
    const [seeded] = await owner.db
      .select()
      .from(link)
      .where(eq(link.teamId, nord.teamIds.SolarSense!))
    await expect(
      as(advisor, (tx) => removeTeamLink(tx, advisor, nord.teamIds.MediTrack!, seeded!.id)),
    ).rejects.toMatchObject({ code: 'link_not_found' })
  })
})

describe('links on tasks', () => {
  it('lets founders add links to tasks of their team and remove only their own', async () => {
    const prototype = await seededTask('Funktionsprototyp des Sensors im Feldtest')
    const own = await as(lena, (tx) => addTaskLink(tx, lena, prototype.id, input))
    created.push(own.id)
    const advisors = await as(advisor, (tx) =>
      addTaskLink(tx, advisor, prototype.id, { title: 'Messprotokoll', url: input.url }),
    )
    created.push(advisors.id)

    const tasks = await as(lena, (tx) => listTasks(tx, lena))
    const links = tasks.find((row) => row.id === prototype.id)!.links
    expect(links.find((row) => row.id === own.id)?.removable).toBe(true)
    expect(links.find((row) => row.id === advisors.id)?.removable).toBe(false)
    const forAdvisor = await as(advisor, (tx) =>
      listTasks(tx, advisor, { teamId: prototype.teamId! }),
    )
    expect(forAdvisor.find((row) => row.id === prototype.id)!.links.every((l) => l.removable)).toBe(
      true,
    )

    await expect(
      as(lena, (tx) => removeTaskLink(tx, lena, prototype.id, advisors.id)),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await as(lena, (tx) => removeTaskLink(tx, lena, prototype.id, own.id))
    await as(advisor, (tx) => removeTaskLink(tx, advisor, prototype.id, advisors.id))
  })

  it('hides internal tasks from founders and refuses other teams', async () => {
    const internal = await seededTask('EXIST-Antrag: Ideenpapier gegenlesen')
    await expect(as(lena, (tx) => addTaskLink(tx, lena, internal.id, input))).rejects.toMatchObject(
      { code: 'task_not_found' },
    )

    const prototype = await seededTask('Funktionsprototyp des Sensors im Feldtest')
    await expect(
      as(sophie, (tx) => addTaskLink(tx, sophie, prototype.id, input)),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(suedAdvisor, (tx) => addTaskLink(tx, suedAdvisor, prototype.id, input)),
    ).rejects.toMatchObject({ code: 'task_not_found' })
  })

  it('removes the links together with the task', async () => {
    const created = await as(advisor, (tx) =>
      createTask(tx, advisor, {
        teamId: nord.teamIds.SolarSense!,
        title: 'Aufgabe mit Link',
        description: '',
        kind: 'task',
        audience: 'team',
        dueDate: null,
      }),
    )
    expect(created.links).toEqual([])
    const added = await as(advisor, (tx) => addTaskLink(tx, advisor, created.id, input))
    await as(advisor, (tx) => deleteTask(tx, advisor, created.id))
    const left = await owner.db
      .select()
      .from(link)
      .where(and(eq(link.id, added.id), eq(link.taskId, created.id)))
    expect(left).toHaveLength(0)
  })
})
