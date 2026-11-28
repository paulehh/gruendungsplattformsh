import type { Database, Tx } from '#layers/core/server/db/client'
import { withTenant } from '#layers/core/server/db/client'
import type { Env } from '#layers/core/server/env'
import type { RequestContext } from '#layers/core/server/services/context'
import { getTeam, requireTeamAccess } from '#layers/core/server/services/teams'
import { DomainError } from '#layers/core/shared/errors'
import { zonedDayKey } from '#layers/core/shared/time'
import type { ConsentArea, ContextItem } from '../../shared/data-policy'
import { CONSENT_AREAS, classesOf, waivesConsent } from '../../shared/data-policy'
import type { BriefingInfoDto, TeamBriefingDto } from '../../shared/types'
import { BRIEFING_SECTIONS, teamBriefingPrompt } from '../prompts/team-briefing'
import type { AiProvider } from '../providers/types'
import { runAi } from './ai'
import { loadTeamContext } from './context-sources'
import { activeProvider, getTeamConsent } from './settings'

export interface BriefingOptions {
  /** Test seam: provider to use instead of the organization's. */
  provider?: AiProvider
  onText?: (delta: string) => void
  signal?: AbortSignal
}

/** Before creating a briefing: which model, which classes, which released areas. */
export async function getBriefingInfo(
  db: Tx,
  ctx: RequestContext,
  env: Env,
  teamId: string,
): Promise<BriefingInfoDto> {
  await requireTeamAccess(db, ctx, teamId, 'assistant.briefing.use')
  const { consent } = await getTeamConsent(db, ctx, teamId)
  const { provider, matrix } = await activeProvider(db, env)
  return {
    teamId,
    provider: { id: provider.id, external: provider.external },
    matrix,
    consent,
    waivesConsent: waivesConsent(provider, ctx.actor.role),
  }
}

type Section = keyof typeof BRIEFING_SECTIONS
const sectionOf = (item: ContextItem): Section => item.area ?? 'profile'

function render(allowed: ContextItem[]): string {
  return (Object.keys(BRIEFING_SECTIONS) as Section[])
    .map((section) => {
      const items = allowed.filter((item) => sectionOf(item) === section)
      if (!items.length) return null
      return `${BRIEFING_SECTIONS[section]}:\n${items.map((item) => `- ${item.title}: ${item.text}`).join('\n')}`
    })
    .filter(Boolean)
    .join('\n\n')
}

/**
 * Summary of a team and preparation for the next consultation (H7). Built
 * from the team's context sources with the advisor's own rights; the
 * organization's matrix applies as for every AI call, the team's opt-in for
 * external models (O4, ADR 0018).
 * Not stored: the advisor reads it and may keep it as a note.
 */
export async function createTeamBriefing(
  db: Database,
  ctx: RequestContext,
  env: Env,
  teamId: string,
  options: BriefingOptions = {},
): Promise<TeamBriefingDto> {
  ctx.authorize('assistant.briefing.use')
  const prepared = await withTenant(db, ctx.scope, async (tx) => {
    const team = await getTeam(tx, ctx, teamId)
    ctx.authorize('assistant.briefing.use', { teamId })
    return { team, items: await loadTeamContext(tx, ctx, teamId) }
  })

  // Master data of the advisory team's CRM (no opt-in area). It only goes out
  // together with released team data – see `requires` below. No names.
  const { team } = prepared
  const profile: ContextItem = {
    dataClass: 'team_internal',
    ref: { type: 'team', id: team.id },
    title: 'Profil',
    text: [
      `Phase: ${team.phaseName ?? 'ohne Phase'}`,
      team.tagline ? `Vorhaben: ${team.tagline}` : null,
      `in der Beratung seit ${zonedDayKey(team.createdAt)}`,
    ]
      .filter(Boolean)
      .join('; '),
  }

  let partial = ''
  let sent: ContextItem[] = []
  const onText = options.onText
  const base = { createdAt: new Date().toISOString() }
  try {
    const result = await runAi(db, ctx, env, {
      purpose: 'team_briefing',
      prompt: teamBriefingPrompt,
      context: [profile, ...prepared.items],
      provider: options.provider,
      // A briefing fits into one note (5000 characters).
      maxTokens: 1100,
      signal: options.signal,
      onText: onText
        ? (delta) => {
            partial += delta
            onText(delta)
          }
        : undefined,
      requires: (allowed) => allowed.some((item) => item.teamId),
      build: (allowed) => {
        sent = allowed
        return {
          messages: [
            {
              role: 'user',
              content: `<kontext>\n${render(allowed)}\n</kontext>\n\nErstelle das Briefing für das nächste Beratungsgespräch mit diesem Team.`,
            },
          ],
          hint: {
            kind: 'briefing',
            items: allowed.map((item) => ({
              section: sectionOf(item),
              title: item.title,
              text: item.text,
            })),
          },
        }
      },
    })
    const withheld = new Set(
      result.blocked.flatMap(({ item, reason }) =>
        reason === 'consent' && item.area ? [item.area] : [],
      ),
    )
    const waived = new Set(result.waived.flatMap((item) => (item.area ? [item.area] : [])))
    return {
      ...base,
      text: result.refused ? '' : result.text,
      status: result.skipped ? 'no_data' : result.refused ? 'refused' : 'complete',
      usedClasses: classesOf(result.allowed),
      blockedClasses: result.blockedClasses,
      withheldAreas: CONSENT_AREAS.filter((area: ConsentArea) => withheld.has(area)),
      waivedAreas: CONSENT_AREAS.filter((area: ConsentArea) => waived.has(area)),
    }
  } catch (error) {
    if (!(error instanceof DomainError) || error.code !== 'ai_cancelled') throw error
    return {
      ...base,
      text: partial,
      status: 'cancelled',
      usedClasses: classesOf(sent),
      blockedClasses: [],
      withheldAreas: [],
      waivedAreas: [],
    }
  }
}
