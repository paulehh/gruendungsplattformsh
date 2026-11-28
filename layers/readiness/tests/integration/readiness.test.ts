import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { membership, organization, task, team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { ForbiddenError } from '../../../core/shared/policy'
import { readinessRound } from '../../server/db/schema'
import { getActiveModel, updateModel } from '../../server/services/model'
import {
  closeRound,
  getAssessmentForm,
  getTeamReadiness,
  listTeamStatuses,
  saveRatings,
  startAssessment,
  submitAssessment,
} from '../../server/services/rounds'
import {
  convertSuggestion,
  listSuggestions,
  prepareSuggestions,
  storeSuggestions,
  updateSuggestion,
} from '../../server/services/suggestions'
import type { ModelDto } from '../../shared/types'

/**
 * Readiness end to end against a real PostgreSQL (runtime role, row level
 * security): the assessment round of one team from the first self-assessment
 * to assigned tasks, with the rights of founders and advisors.
 */
const app = connectAsApp()
const owner = connectAsOwner()

let nordId: string
let teams: Record<string, string>
let advisor: RequestContext
let founder: RequestContext // LinguaBridge member, created below
let otherFounder: RequestContext // SolarSense
let foreignAdvisor: RequestContext // Südhafen
let model: ModelDto

async function contextOf(email: string): Promise<RequestContext> {
  const [row] = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.email, email))
  const ctx = await buildContext(app.db, modules, row!)
  if (ctx === 'no_membership') throw new Error(`no membership: ${email}`)
  return ctx
}
const as = <T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) => withTenant(app.db, ctx.scope, fn)

function ratingsFor(levels: number[], rationale = 'Begründung mit ausreichender Länge.') {
  return model.dimensions.map((dimension, index) => ({
    dimensionId: dimension.id,
    level: levels[index]!,
    rationale,
    evidence: '',
  }))
}

beforeAll(async () => {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, 'nordstadt'))
  nordId = org!.id
  const rows = await owner.db.select().from(team).where(eq(team.organizationId, nordId))
  teams = Object.fromEntries(rows.map((row) => [row.name, row.id]))

  // A founder for LinguaBridge – a team without any rounds in the seed.
  const { teamMember } = await import('../../../core/server/db/schema')
  const [created] = await owner.db
    .insert(user)
    .values({ name: 'Test Gründerin', email: `rd-${Date.now()}@test.example` })
    .returning()
  await owner.db
    .insert(membership)
    .values({ organizationId: nordId, userId: created!.id, role: 'founder' })
  await owner.db
    .insert(teamMember)
    .values({ organizationId: nordId, teamId: teams.LinguaBridge!, userId: created!.id })

  advisor = await contextOf('beratung@nordstadt.example')
  founder = await contextOf(created!.email)
  otherFounder = await contextOf('team@nordstadt.example')
  foreignAdvisor = await contextOf('beratung@suedhafen.example')
  model = (await as(advisor, (tx) => getActiveModel(tx, nordId)))!
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('model per organization', () => {
  it('gives every organization its own model', async () => {
    const foreign = await as(foreignAdvisor, (tx) =>
      getActiveModel(tx, foreignAdvisor.organization.id),
    )
    expect(model.dimensions).toHaveLength(6)
    expect(model.dimensions.every((dimension) => dimension.levels.length === 9)).toBe(true)
    expect(foreign!.id).not.toBe(model.id)
    expect(foreign!.name).not.toBe(model.name)
    // Asking for another organization's model from inside one's own tenant finds nothing.
    expect(await as(advisor, (tx) => getActiveModel(tx, foreignAdvisor.organization.id))).toBeNull()
  })

  it('lets only admins edit the model and keeps its structure', async () => {
    const input = {
      name: model.name,
      description: model.description,
      dimensions: model.dimensions.map((dimension) => ({
        id: dimension.id,
        name: dimension.name,
        shortName: dimension.shortName,
        description: dimension.description,
        levels: dimension.levels,
      })),
    }
    await expect(as(advisor, (tx) => updateModel(tx, advisor, input))).rejects.toBeInstanceOf(
      ForbiddenError,
    )

    const admin = await contextOf('admin@nordstadt.example')
    const renamed = { ...input, name: 'Innovationsreife (angepasst)' }
    expect((await as(admin, (tx) => updateModel(tx, admin, renamed))).name).toBe(
      'Innovationsreife (angepasst)',
    )
    await expect(
      as(admin, (tx) =>
        updateModel(tx, admin, { ...input, dimensions: input.dimensions.slice(1) }),
      ),
    ).rejects.toMatchObject({ code: 'readiness_model_structure' })
    await as(admin, (tx) => updateModel(tx, admin, input))
  })
})

describe('assessment round', () => {
  let selfId: string
  let externalId: string
  let roundId: string

  it('lets founders assess only their own team and never externally', async () => {
    await expect(
      as(founder, (tx) => startAssessment(tx, founder, teams.SolarSense!, 'self')),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(founder, (tx) => startAssessment(tx, founder, teams.LinguaBridge!, 'external')),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(advisor, (tx) => startAssessment(tx, advisor, teams.LinguaBridge!, 'self')),
    ).rejects.toBeInstanceOf(ForbiddenError)
    const started = await as(founder, (tx) =>
      startAssessment(tx, founder, teams.LinguaBridge!, 'self'),
    )
    selfId = started.assessmentId
    roundId = started.roundId
    // Starting again continues the same draft.
    expect(
      (await as(founder, (tx) => startAssessment(tx, founder, teams.LinguaBridge!, 'self')))
        .assessmentId,
    ).toBe(selfId)
  })

  it('requires level and rationale for every dimension before submitting', async () => {
    await as(founder, (tx) =>
      saveRatings(tx, founder, selfId, { ratings: ratingsFor([3, 2, 2, 1, 2, 1]).slice(0, 3) }),
    )
    await expect(as(founder, (tx) => submitAssessment(tx, founder, selfId))).rejects.toMatchObject({
      code: 'assessment_incomplete',
    })
    await expect(
      as(founder, (tx) =>
        saveRatings(tx, founder, selfId, {
          ratings: [
            {
              dimensionId: '00000000-0000-4000-8000-000000000000',
              level: 1,
              rationale: '',
              evidence: '',
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: 'unknown_dimension' })
  })

  it('hides the self-assessment draft from the advisory team', async () => {
    const view = await as(advisor, (tx) => getTeamReadiness(tx, advisor, teams.LinguaBridge!))
    expect(view.rounds[0]!.self).toMatchObject({ status: 'draft', visible: false, ratings: [] })
    await expect(
      as(advisor, (tx) => getAssessmentForm(tx, advisor, selfId)),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('freezes the self-assessment once submitted', async () => {
    await as(founder, (tx) =>
      saveRatings(tx, founder, selfId, { ratings: ratingsFor([3, 2, 2, 1, 2, 1]) }),
    )
    expect(await as(founder, (tx) => submitAssessment(tx, founder, selfId))).toMatchObject({
      roundClosed: false,
    })
    await expect(
      as(founder, (tx) =>
        saveRatings(tx, founder, selfId, { ratings: ratingsFor([9, 9, 9, 9, 9, 9]) }),
      ),
    ).rejects.toMatchObject({ code: 'assessment_not_editable' })
    await expect(
      as(founder, (tx) => startAssessment(tx, founder, teams.LinguaBridge!, 'self')),
    ).rejects.toMatchObject({
      code: 'assessment_already_submitted',
    })
  })

  it('shows the submitted self-assessment next to the external assessment', async () => {
    externalId = (
      await as(advisor, (tx) => startAssessment(tx, advisor, teams.LinguaBridge!, 'external'))
    ).assessmentId
    const form = await as(advisor, (tx) => getAssessmentForm(tx, advisor, externalId))
    expect(form.editable).toBe(true)
    expect(form.counterpart?.ratings.map((rating) => rating.level)).toEqual([3, 2, 2, 1, 2, 1])
    await expect(
      as(founder, (tx) => getAssessmentForm(tx, founder, externalId)),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('keeps the external draft from the team and closes the round when both are submitted', async () => {
    await as(advisor, (tx) =>
      saveRatings(tx, advisor, externalId, { ratings: ratingsFor([1, 2, 2, 1, 2, 2]) }),
    )
    const before = await as(founder, (tx) => getTeamReadiness(tx, founder, teams.LinguaBridge!))
    expect(before.rounds[0]!.external).toMatchObject({
      status: 'draft',
      visible: false,
      ratings: [],
    })

    expect(await as(advisor, (tx) => submitAssessment(tx, advisor, externalId))).toMatchObject({
      roundClosed: true,
    })
    const after = await as(founder, (tx) => getTeamReadiness(tx, founder, teams.LinguaBridge!))
    expect(after.rounds[0]).toMatchObject({ status: 'closed' })
    expect(after.rounds[0]!.external!.ratings.map((rating) => rating.level)).toEqual([
      1, 2, 2, 1, 2, 2,
    ])
    expect(after.permissions).toEqual({
      canSelfAssess: true,
      canExternalAssess: false,
      canManageRounds: false,
      canManageSuggestions: false,
    })
  })

  it('opens a new round after the previous one is closed', async () => {
    const next = await as(founder, (tx) =>
      startAssessment(tx, founder, teams.LinguaBridge!, 'self'),
    )
    expect(next.roundId).not.toBe(roundId)
    const [row] = await owner.db
      .select()
      .from(readinessRound)
      .where(eq(readinessRound.id, next.roundId))
    expect(row).toMatchObject({ status: 'open', title: 'Bewertungsrunde 2' })
    // An advisor cannot close a round nobody has submitted anything for.
    await expect(as(advisor, (tx) => closeRound(tx, advisor, next.roundId))).rejects.toMatchObject({
      code: 'round_without_assessment',
    })
    await expect(as(founder, (tx) => closeRound(tx, founder, next.roundId))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
  })

  it('generates rule-based suggestions once and lets only advisors manage them', async () => {
    await expect(
      as(founder, (tx) => prepareSuggestions(tx, founder, roundId)),
    ).rejects.toBeInstanceOf(ForbiddenError)

    const context = await as(advisor, (tx) => prepareSuggestions(tx, advisor, roundId))
    // External levels are authoritative: customer is at 1 → criteria of level 2.
    const customer = model.dimensions[0]!
    expect(
      context.ruleDrafts
        .filter((draft) => draft.dimensionId === customer.id)
        .map((draft) => draft.title),
    ).toEqual(customer.levels[1]!.criteria)
    expect(context.aiRequest?.dimensions[0]).toMatchObject({ key: 'customer', currentLevel: 1 })

    const stored = await as(advisor, (tx) =>
      storeSuggestions(tx, advisor, context, [
        {
          dimensionId: customer.id,
          targetLevel: 2,
          title: 'Wettbewerber mit dem Leitfaden recherchieren',
          description: 'Aus der Wissensdatenbank.',
          sources: [
            {
              articleId: '00000000-0000-4000-8000-000000000001',
              slug: 'leitfaden',
              title: 'Leitfaden',
            },
          ],
        },
      ]),
    )
    expect(stored.rule).toBe(context.ruleDrafts.length)
    expect(stored.ai).toBe(1)
    const again = await as(advisor, (tx) => prepareSuggestions(tx, advisor, roundId))
    expect(again.ruleDrafts).toHaveLength(0)
  })

  it('shows founders only released suggestions and turns them into tasks', async () => {
    const all = await as(advisor, (tx) => listSuggestions(tx, advisor, teams.LinguaBridge!))
    expect(all.length).toBeGreaterThan(2)
    expect(
      await as(founder, (tx) => listSuggestions(tx, founder, teams.LinguaBridge!)),
    ).toHaveLength(0)
    await expect(
      as(otherFounder, (tx) => listSuggestions(tx, otherFounder, teams.LinguaBridge!)),
    ).rejects.toBeInstanceOf(ForbiddenError)

    const [first, second, third] = all
    await as(advisor, (tx) =>
      updateSuggestion(tx, advisor, first!.id, { status: 'approved', title: 'Angepasster Titel' }),
    )
    await as(advisor, (tx) => updateSuggestion(tx, advisor, third!.id, { status: 'rejected' }))
    await expect(
      as(founder, (tx) => updateSuggestion(tx, founder, second!.id, { status: 'approved' })),
    ).rejects.toBeInstanceOf(ForbiddenError)

    const converted = await as(advisor, (tx) =>
      convertSuggestion(tx, advisor, second!.id, { kind: 'milestone', dueDate: '2027-03-31' }),
    )
    expect(converted.status).toBe('converted')
    const [created] = await owner.db.select().from(task).where(eq(task.id, converted.taskId!))
    expect(created).toMatchObject({
      teamId: teams.LinguaBridge,
      kind: 'milestone',
      audience: 'team',
      sourceType: 'readiness_suggestion',
      sourceId: second!.id,
      dueDate: '2027-03-31',
    })
    await expect(
      as(advisor, (tx) =>
        convertSuggestion(tx, advisor, second!.id, { kind: 'task', dueDate: null }),
      ),
    ).rejects.toMatchObject({ code: 'suggestion_already_converted' })
    await expect(
      as(advisor, (tx) =>
        convertSuggestion(tx, advisor, third!.id, { kind: 'task', dueDate: null }),
      ),
    ).rejects.toMatchObject({ code: 'suggestion_rejected' })

    const released = await as(founder, (tx) => listSuggestions(tx, founder, teams.LinguaBridge!))
    expect(released.map((entry) => entry.status).sort()).toEqual(['approved', 'converted'])
    expect(released.find((entry) => entry.status === 'approved')!.title).toBe('Angepasster Titel')
  })
})

describe('overview and tenant isolation', () => {
  it('lists every team for advisors and only own teams for founders', async () => {
    const forAdvisor = await as(advisor, (tx) => listTeamStatuses(tx, advisor))
    expect(forAdvisor.map((status) => status.teamName).sort()).toEqual(Object.keys(teams).sort())
    const solar = forAdvisor.find((status) => status.teamName === 'SolarSense')!
    expect(solar).toMatchObject({
      roundStatus: 'open',
      selfStatus: 'submitted',
      externalStatus: null,
    })
    expect(Object.keys(solar.levels)).toHaveLength(6)

    const forFounder = await as(otherFounder, (tx) => listTeamStatuses(tx, otherFounder))
    expect(forFounder.map((status) => status.teamName)).toEqual(['SolarSense'])
  })

  it('does not reveal teams, rounds or assessments of another organization', async () => {
    await expect(
      as(foreignAdvisor, (tx) => getTeamReadiness(tx, foreignAdvisor, teams.SolarSense!)),
    ).rejects.toMatchObject({ code: 'team_not_found' })
    const [anyRound] = await owner.db
      .select()
      .from(readinessRound)
      .where(eq(readinessRound.organizationId, nordId))
    await expect(
      as(foreignAdvisor, (tx) => closeRound(tx, foreignAdvisor, anyRound!.id)),
    ).rejects.toMatchObject({
      code: 'round_not_found',
    })
    await expect(
      as(foreignAdvisor, (tx) => prepareSuggestions(tx, foreignAdvisor, anyRound!.id)),
    ).rejects.toMatchObject({
      code: 'round_not_found',
    })
  })
})
