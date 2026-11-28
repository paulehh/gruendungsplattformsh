import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { membership, organization, team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { DomainError } from '../../../core/shared/errors'
import { ForbiddenError } from '../../../core/shared/policy'
import { applyOperation, createDoc, readContent } from '../../shared/doc'
import { MAX_NOTES_PER_FIELD } from '../../shared/fields'
import { canvasBoard, canvasComment, canvasVersion } from '../../server/db/schema'
import {
  applyBoardOperations,
  createBoard,
  getBoard,
  getTeamCanvas,
  listBoards,
} from '../../server/services/boards'
import {
  createComment,
  deleteComment,
  listComments,
  setCommentResolved,
} from '../../server/services/comments'
import { liveDocs } from '../../server/services/live'
import {
  createVersion,
  getVersion,
  listVersions,
  restoreVersion,
} from '../../server/services/versions'

/**
 * Canvas rules against a real PostgreSQL with the unprivileged runtime role:
 * only the team edits its canvas, the advisory team reads it, and nothing
 * crosses organizations.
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
  const result = await buildContext(app.db, modules, fixture.users[key]!)
  if (result === 'no_membership') throw new Error(`no membership for ${key}`)
  return result
}

function as<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) {
  return withTenant(app.db, ctx.scope, fn)
}

let advisor: RequestContext
let founder: RequestContext // SolarSense
let otherFounder: RequestContext // MediTrack
let suedAdvisor: RequestContext
let solarBoardId: string

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  advisor = await contextFor(nord, 'beratung')
  founder = await contextFor(nord, 'team')
  otherFounder = await contextFor(nord, 'team2')
  suedAdvisor = await contextFor(sued, 'beratung')
  const [board] = await owner.db
    .select({ id: canvasBoard.id })
    .from(canvasBoard)
    .where(eq(canvasBoard.teamId, nord.teamIds.SolarSense!))
  solarBoardId = board!.id
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('row level security on canvas tables', () => {
  it('shows nothing without an organization context', async () => {
    expect(await app.db.select().from(canvasBoard)).toHaveLength(0)
    expect(await app.db.select().from(canvasVersion)).toHaveLength(0)
    expect(await app.db.select().from(canvasComment)).toHaveLength(0)
  })

  it('hides boards of other organizations', async () => {
    const rows = await withTenant(app.db, { organizationId: sued.orgId }, (tx) =>
      tx.select().from(canvasBoard),
    )
    expect(rows.every((row) => row.organizationId === sued.orgId)).toBe(true)
    await expect(as(suedAdvisor, (tx) => getBoard(tx, suedAdvisor, solarBoardId))).rejects.toThrow(
      'canvas_not_found',
    )
    await expect(
      as(suedAdvisor, (tx) => getTeamCanvas(tx, suedAdvisor, nord.teamIds.SolarSense!)),
    ).rejects.toThrow('team_not_found')
  })
})

describe('reading', () => {
  it('lets the team and the advisory team read the seeded canvas', async () => {
    const own = await as(founder, (tx) => getTeamCanvas(tx, founder, nord.teamIds.SolarSense!))
    expect(own.board?.noteCount).toBeGreaterThan(10)
    expect(own.board?.content.revenue_streams.map((note) => note.text)).toContain(
      'Optionales Abo für Prognosen',
    )
    const seen = await as(advisor, (tx) => getBoard(tx, advisor, solarBoardId))
    expect(seen.content).toEqual(own.board!.content)
  })

  it('refuses founders of another team (403, the team exists in the same organization)', async () => {
    await expect(
      as(otherFounder, (tx) => getTeamCanvas(tx, otherFounder, nord.teamIds.SolarSense!)),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(otherFounder, (tx) => getBoard(tx, otherFounder, solarBoardId)),
    ).rejects.toThrow(ForbiddenError)
  })

  it('lists the teams with the state of their canvas', async () => {
    const all = await as(advisor, (tx) => listBoards(tx, advisor))
    const solar = all.find((row) => row.teamName === 'SolarSense')!
    expect(solar.boardId).toBe(solarBoardId)
    expect(solar.filledFields).toBe(9)
    expect(solar.openComments).toBe(1)
    expect(all.find((row) => row.teamName === 'LinguaBridge')?.boardId).toBeNull()

    const own = await as(founder, (tx) => listBoards(tx, founder))
    expect(own.map((row) => row.teamName)).toEqual(['SolarSense'])
  })
})

describe('editing', () => {
  it('lets founders create the canvas of their own team – once', async () => {
    const teamId = nord.teamIds.MediTrack!
    const first = await as(otherFounder, (tx) => createBoard(tx, otherFounder, teamId))
    const second = await as(otherFounder, (tx) => createBoard(tx, otherFounder, teamId))
    expect(second.id).toBe(first.id)
    expect(first.noteCount).toBe(0)
    await expect(
      as(founder, (tx) => createBoard(tx, founder, nord.teamIds.GreenLoop!)),
    ).rejects.toThrow(ForbiddenError)
    await expect(as(advisor, (tx) => createBoard(tx, advisor, teamId))).rejects.toThrow(
      ForbiddenError,
    )
  })

  it('applies operations of the team and counts revisions', async () => {
    const before = await as(founder, (tx) => getBoard(tx, founder, solarBoardId))
    const id = randomUUID()
    const result = await as(founder, (tx) =>
      applyBoardOperations(tx, founder, solarBoardId, [
        { type: 'add', id, field: 'key_resources', text: 'Förderung für Prototypen', index: 0 },
      ]),
    )
    expect(result.state).not.toBeNull()
    expect(result.board.revision).toBe(before.revision + 1)
    expect(result.board.noteCount).toBe(before.noteCount + 1)
    expect(result.board.content.key_resources[0]).toEqual({ id, text: 'Förderung für Prototypen' })
    expect(result.board.updatedByName).toBe(founder.user.name)

    // Repeating the same operation changes nothing and writes nothing.
    const again = await as(founder, (tx) =>
      applyBoardOperations(tx, founder, solarBoardId, [
        { type: 'add', id, field: 'key_resources', text: 'Förderung für Prototypen' },
      ]),
    )
    expect(again.state).toBeNull()
    expect(again.board.revision).toBe(result.board.revision)

    await as(founder, (tx) =>
      applyBoardOperations(tx, founder, solarBoardId, [{ type: 'remove', id }]),
    )
  })

  it('refuses edits by the advisory team, other teams and other organizations', async () => {
    const operation = {
      type: 'add' as const,
      id: randomUUID(),
      field: 'channels' as const,
      text: 'Nicht erlaubt',
    }
    await expect(
      as(advisor, (tx) => applyBoardOperations(tx, advisor, solarBoardId, [operation])),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(otherFounder, (tx) => applyBoardOperations(tx, otherFounder, solarBoardId, [operation])),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(suedAdvisor, (tx) => applyBoardOperations(tx, suedAdvisor, solarBoardId, [operation])),
    ).rejects.toThrow('canvas_not_found')
  })

  it('stops at the note limit of a field and keeps the board unchanged', async () => {
    const { id: boardId } = await as(otherFounder, (tx) =>
      createBoard(tx, otherFounder, nord.teamIds.MediTrack!),
    )
    const operations = Array.from({ length: MAX_NOTES_PER_FIELD + 1 }, (_, n) => ({
      type: 'add' as const,
      id: randomUUID(),
      field: 'channels' as const,
      text: `Kanal ${n + 1}`,
    }))
    const failure = await as(otherFounder, (tx) =>
      applyBoardOperations(tx, otherFounder, boardId, operations.slice(0, 50)),
    ).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(DomainError)
    expect((failure as DomainError).code).toBe('canvas_field_full')
    const board = await as(otherFounder, (tx) => getBoard(tx, otherFounder, boardId))
    expect(board.noteCount).toBe(0)
  })
})

describe('live documents', () => {
  it('merges an open realtime session before saving and hands the result back to it', async () => {
    const stored = await as(founder, (tx) => getBoard(tx, founder, solarBoardId))
    const live = createDoc()
    // The live session started from the stored state and has an unsaved note.
    const [row] = await owner.db
      .select({ state: canvasBoard.state })
      .from(canvasBoard)
      .where(eq(canvasBoard.id, solarBoardId))
    Y.applyUpdate(live, row!.state)
    const unsaved = randomUUID()
    applyOperation(live, { type: 'add', id: unsaved, field: 'channels', text: 'Live getippt' })
    liveDocs.register(solarBoardId, live)
    try {
      const viaHttp = randomUUID()
      const result = await as(founder, (tx) =>
        applyBoardOperations(tx, founder, solarBoardId, [
          { type: 'add', id: viaHttp, field: 'channels', text: 'Über HTTP' },
        ]),
      )
      const channelIds = result.board.content.channels.map((note) => note.id)
      expect(channelIds).toContain(unsaved)
      expect(channelIds).toContain(viaHttp)
      expect(result.board.noteCount).toBe(stored.noteCount + 2)

      liveDocs.publish(solarBoardId, result.state!)
      expect(readContent(live).channels.map((note) => note.id)).toEqual(channelIds)

      await as(founder, (tx) =>
        applyBoardOperations(tx, founder, solarBoardId, [
          { type: 'remove', id: unsaved },
          { type: 'remove', id: viaHttp },
        ]),
      )
    } finally {
      liveDocs.unregister(solarBoardId, live)
    }
  })
})

describe('versions', () => {
  it('lists the seeded draft for the team and the advisory team, not for other teams', async () => {
    const own = await as(founder, (tx) => listVersions(tx, founder, solarBoardId))
    const draft = own.find((version) => version.name === 'Erster Entwurf nach dem Kick-off')!
    expect(draft.source).toBe('manual')
    const detail = await as(advisor, (tx) => getVersion(tx, advisor, draft.id))
    expect(detail.noteCount).toBe(6)
    expect(detail.content.customer_segments.map((note) => note.text)).toEqual([
      'Mieter:innen mit Balkonkraftwerk',
    ])
    await expect(
      as(otherFounder, (tx) => listVersions(tx, otherFounder, solarBoardId)),
    ).rejects.toThrow(ForbiddenError)
    await expect(as(otherFounder, (tx) => getVersion(tx, otherFounder, draft.id))).rejects.toThrow(
      ForbiddenError,
    )
    await expect(as(suedAdvisor, (tx) => getVersion(tx, suedAdvisor, draft.id))).rejects.toThrow(
      'canvas_version_not_found',
    )
  })

  it('lets only the team save and restore versions', async () => {
    await expect(
      as(advisor, (tx) => createVersion(tx, advisor, solarBoardId, 'Beratung')),
    ).rejects.toThrow(ForbiddenError)
    const [anyVersion] = await as(advisor, (tx) => listVersions(tx, advisor, solarBoardId))
    await expect(as(advisor, (tx) => restoreVersion(tx, advisor, anyVersion!.id))).rejects.toThrow(
      ForbiddenError,
    )
  })

  it('restores a version and keeps the replaced state as an automatic version', async () => {
    const saved = await as(founder, (tx) =>
      createVersion(tx, founder, solarBoardId, 'Vor dem Workshop'),
    )
    const [newest] = await as(founder, (tx) => listVersions(tx, founder, solarBoardId))
    expect(newest!.id).toBe(saved.id)
    const snapshot = (await as(founder, (tx) => getVersion(tx, founder, saved.id))).content

    const extra = randomUUID()
    await as(founder, (tx) =>
      applyBoardOperations(tx, founder, solarBoardId, [
        { type: 'add', id: extra, field: 'cost_structure', text: 'Messestand' },
      ]),
    )
    const restored = await as(founder, (tx) => restoreVersion(tx, founder, saved.id))
    expect(restored.board.content).toEqual(snapshot)
    expect(restored.backup.source).toBe('before_restore')
    expect(restored.backup.name).toBe('Vor dem Workshop')

    const backup = await as(founder, (tx) => getVersion(tx, founder, restored.backup.id))
    expect(backup.content.cost_structure.map((note) => note.id)).toContain(extra)
    expect(backup.noteCount).toBe(restored.board.noteCount + 1)
  })
})

describe('comments', () => {
  it('shows the comments of the advisory team to the team, not to other teams or tenants', async () => {
    const seen = await as(founder, (tx) => listComments(tx, founder, solarBoardId))
    expect(seen.map((comment) => comment.field)).toEqual(['customer_segments', 'revenue_streams'])
    expect(seen[0]!.resolvedByName).toBe(founder.user.name)
    expect(seen[1]!.resolvedAt).toBeNull()
    await expect(
      as(otherFounder, (tx) => listComments(tx, otherFounder, solarBoardId)),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(suedAdvisor, (tx) => listComments(tx, suedAdvisor, solarBoardId)),
    ).rejects.toThrow('canvas_not_found')
  })

  it('lets the advisory team write and delete, and both sides resolve', async () => {
    const input = { field: 'channels' as const, body: 'Wie viele Baumärkte haben Sie angefragt?' }
    await expect(
      as(founder, (tx) => createComment(tx, founder, solarBoardId, input)),
    ).rejects.toThrow(ForbiddenError)
    const comment = await as(advisor, (tx) => createComment(tx, advisor, solarBoardId, input))
    expect(comment.authorName).toBe(advisor.user.name)

    const overview = await as(advisor, (tx) => listBoards(tx, advisor))
    expect(overview.find((row) => row.boardId === solarBoardId)!.openComments).toBe(2)

    const resolved = await as(founder, (tx) => setCommentResolved(tx, founder, comment.id, true))
    expect(resolved.resolvedAt).not.toBeNull()
    expect(resolved.resolvedByName).toBe(founder.user.name)
    const reopened = await as(advisor, (tx) => setCommentResolved(tx, advisor, comment.id, false))
    expect(reopened.resolvedAt).toBeNull()

    await expect(
      as(otherFounder, (tx) => setCommentResolved(tx, otherFounder, comment.id, true)),
    ).rejects.toThrow(ForbiddenError)
    await expect(
      as(suedAdvisor, (tx) => setCommentResolved(tx, suedAdvisor, comment.id, true)),
    ).rejects.toThrow('canvas_comment_not_found')
    await expect(as(founder, (tx) => deleteComment(tx, founder, comment.id))).rejects.toThrow(
      ForbiddenError,
    )
    await as(advisor, (tx) => deleteComment(tx, advisor, comment.id))
    const after = await as(advisor, (tx) => listComments(tx, advisor, solarBoardId))
    expect(after.some((entry) => entry.id === comment.id)).toBe(false)
  })
})
