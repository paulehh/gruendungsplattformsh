import { count, desc, eq, inArray, sql } from 'drizzle-orm'
import type { Tx } from '#layers/core/server/db/client'
import { team, user } from '#layers/core/server/db/schema'
import type { Env } from '#layers/core/server/env'
import type { RequestContext } from '#layers/core/server/services/context'
import { requireTeamAccess } from '#layers/core/server/services/teams'
import { invalid } from '#layers/core/shared/errors'
import type { z } from 'zod'
import type { ConsentArea, DataClass, ProviderId } from '../../shared/data-policy'
import { CONSENT_AREAS, DATA_CLASSES, resolveMatrix } from '../../shared/data-policy'
import type {
  AiAuditEntryDto,
  AiSettingsDto,
  AssistantStatusDto,
  consentUpdateSchema,
  settingsUpdateSchema,
} from '../../shared/types'
import { aiAuditLog, aiDataPolicy, aiSettings, aiTeamConsent } from '../db/schema'
import { listProviders, resolveProviderId } from '../providers'

async function loadConfig(db: Tx) {
  const [settings] = await db.select({ providerId: aiSettings.providerId }).from(aiSettings)
  const policyRows = await db
    .select({
      providerId: aiDataPolicy.providerId,
      dataClass: aiDataPolicy.dataClass,
      allowed: aiDataPolicy.allowed,
    })
    .from(aiDataPolicy)
  return { chosen: settings?.providerId ?? null, policyRows }
}

function emptyConsent(): Record<ConsentArea, boolean> {
  return Object.fromEntries(CONSENT_AREAS.map((area) => [area, false])) as Record<
    ConsentArea,
    boolean
  >
}

async function consentOf(
  db: Tx,
  teamIds: string[],
): Promise<Map<string, Record<ConsentArea, boolean>>> {
  const result = new Map(teamIds.map((id) => [id, emptyConsent()]))
  if (teamIds.length === 0) return result
  const rows = await db.select().from(aiTeamConsent).where(inArray(aiTeamConsent.teamId, teamIds))
  for (const row of rows) {
    if ((CONSENT_AREAS as readonly string[]).includes(row.area)) {
      result.get(row.teamId)![row.area as ConsentArea] = row.allowed
    }
  }
  return result
}

/** Transparency for the user: which model answers and what it may see. */
export async function getAssistantStatus(
  db: Tx,
  ctx: RequestContext,
  env: Env,
): Promise<AssistantStatusDto> {
  ctx.authorize('assistant.chat.use')
  const config = await loadConfig(db)
  const provider = listProviders(env).find(
    (entry) => entry.id === resolveProviderId(env, config.chosen),
  )!
  const consent = await consentOf(
    db,
    ctx.teams.map((entry) => entry.id),
  )
  return {
    provider: { id: provider.id, model: provider.model, external: provider.external },
    matrix: resolveMatrix(provider, config.policyRows),
    teams: ctx.teams.map((entry) => ({
      id: entry.id,
      name: entry.name,
      consent: consent.get(entry.id)!,
    })),
  }
}

export async function getTeamConsent(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<{ teamId: string; teamName: string; consent: Record<ConsentArea, boolean> }> {
  const found = await requireTeamAccess(db, ctx, teamId, 'assistant.consent.read')
  return { teamId, teamName: found.name, consent: (await consentOf(db, [teamId])).get(teamId)! }
}

/** Only the team itself decides which of its areas the assistant may use. */
export async function updateTeamConsent(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: z.output<typeof consentUpdateSchema>,
): Promise<Record<ConsentArea, boolean>> {
  await requireTeamAccess(db, ctx, teamId, 'assistant.consent.manage')
  for (const area of CONSENT_AREAS) {
    const allowed = input.areas[area]
    if (allowed === undefined) continue
    await db
      .insert(aiTeamConsent)
      .values({
        organizationId: ctx.organization.id,
        teamId,
        area,
        allowed,
        updatedBy: ctx.user.id,
      })
      .onConflictDoUpdate({
        target: [aiTeamConsent.teamId, aiTeamConsent.area],
        set: { allowed, updatedBy: ctx.user.id, updatedAt: new Date() },
      })
  }
  return (await consentOf(db, [teamId])).get(teamId)!
}

export async function getAiSettings(db: Tx, ctx: RequestContext, env: Env): Promise<AiSettingsDto> {
  ctx.authorize('assistant.settings.manage')
  const config = await loadConfig(db)
  const providers = listProviders(env)
  return {
    providerId: resolveProviderId(env, config.chosen),
    providers,
    matrix: Object.fromEntries(
      providers.map((provider) => [provider.id, resolveMatrix(provider, config.policyRows)]),
    ) as AiSettingsDto['matrix'],
  }
}

export async function updateAiSettings(
  db: Tx,
  ctx: RequestContext,
  env: Env,
  input: z.output<typeof settingsUpdateSchema>,
): Promise<AiSettingsDto> {
  ctx.authorize('assistant.settings.manage')
  const provider = listProviders(env).find((entry) => entry.id === input.providerId)
  if (!provider?.configured) throw invalid('ai_provider_not_configured')

  await db
    .insert(aiSettings)
    .values({ organizationId: ctx.organization.id, providerId: input.providerId })
    .onConflictDoUpdate({
      target: aiSettings.organizationId,
      set: { providerId: input.providerId, updatedAt: new Date() },
    })

  for (const [providerId, classes] of Object.entries(input.matrix) as Array<
    [ProviderId, Partial<Record<DataClass, boolean>>]
  >) {
    for (const dataClass of DATA_CLASSES) {
      const allowed = classes[dataClass]
      if (allowed === undefined) continue
      await db
        .insert(aiDataPolicy)
        .values({ organizationId: ctx.organization.id, providerId, dataClass, allowed })
        .onConflictDoUpdate({
          target: [aiDataPolicy.organizationId, aiDataPolicy.providerId, aiDataPolicy.dataClass],
          set: { allowed, updatedAt: new Date() },
        })
    }
  }
  return getAiSettings(db, ctx, env)
}

export async function listAiAudit(
  db: Tx,
  ctx: RequestContext,
  options: { page: number; pageSize: number },
): Promise<{ items: AiAuditEntryDto[]; total: number }> {
  ctx.authorize('assistant.audit.read')
  const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(aiAuditLog)
  const rows = await db
    .select({
      entry: aiAuditLog,
      userName: user.name,
      recordCount: sql<number>`jsonb_array_length(${aiAuditLog.recordRefs})::int`,
    })
    .from(aiAuditLog)
    .leftJoin(user, eq(user.id, aiAuditLog.userId))
    .orderBy(desc(aiAuditLog.createdAt))
    .limit(options.pageSize)
    .offset((options.page - 1) * options.pageSize)
  return {
    total,
    items: rows.map(({ entry, userName, recordCount }) => ({
      id: entry.id,
      createdAt: entry.createdAt.toISOString(),
      userName,
      purpose: entry.purpose,
      providerId: entry.providerId,
      model: entry.model,
      external: entry.external,
      dataClasses: entry.dataClasses,
      blockedDataClasses: entry.blockedDataClasses,
      recordCount,
      inputTokens: entry.inputTokens,
      outputTokens: entry.outputTokens,
      durationMs: entry.durationMs,
      status: entry.status,
      escalated: entry.escalated,
    })),
  }
}

/** Team names for the consent overview of the advisory team. */
export async function listConsentOverview(
  db: Tx,
  ctx: RequestContext,
): Promise<Array<{ teamId: string; teamName: string; consent: Record<ConsentArea, boolean> }>> {
  ctx.teamScope('assistant.consent.read')
  const teams = await db.select({ id: team.id, name: team.name }).from(team).orderBy(team.name)
  const visible = teams.filter((entry) => ctx.can('assistant.consent.read', { teamId: entry.id }))
  const consent = await consentOf(
    db,
    visible.map((entry) => entry.id),
  )
  return visible.map((entry) => ({
    teamId: entry.id,
    teamName: entry.name,
    consent: consent.get(entry.id)!,
  }))
}
