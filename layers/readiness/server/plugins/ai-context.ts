import { registerAiContextSource } from '#layers/assistant/server/services/context-sources'
import { ADVISORY_ONLY, EVERYONE } from '#layers/assistant/shared/data-policy'
import { canSeeAssessment, effectiveLevels } from '../../shared/logic'
import { getTeamReadiness } from '../services/rounds'

/**
 * Readiness as context for the AI assistant: the current level per dimension
 * and what the next level asks for. Loaded with the caller's own rights; the
 * assistant applies the data class matrix and the team's opt-in on top.
 *
 * Only submitted assessments count. The advisory team sees every submitted
 * one; the team sees an external assessment only once its own
 * self-assessment is submitted or the round is closed (H18: `visibleTo`).
 */
export default defineNitroPlugin(() => {
  registerAiContextSource({
    id: 'readiness.status',
    moduleId: 'readiness',
    area: 'readiness',
    dataClass: 'team_internal',
    visibleTo: EVERYONE,
    async load(db, ctx, teamId) {
      if (!ctx.can('readiness.status.read', { teamId })) return []
      const data = await getTeamReadiness(db, ctx, teamId)
      for (const round of data.rounds) {
        const levels = effectiveLevels(data.model.dimensions, round.self, round.external)
        if (levels.every((entry) => entry.level === null)) continue
        const teamSeesExternal =
          round.external !== null &&
          canSeeAssessment('team', 'external', {
            status: round.external.status,
            counterpartSubmitted: round.self?.status === 'submitted',
            roundClosed: round.status === 'closed',
          })
        return data.model.dimensions.flatMap((dimension) => {
          const effective = levels.find((entry) => entry.dimensionId === dimension.id)
          const level = effective?.level ?? null
          if (level === null) return []
          const current = dimension.levels.find((entry) => entry.level === level)
          const next = dimension.levels.find((entry) => entry.level === level + 1)
          return [
            {
              ref: { type: 'readiness_level', id: `${round.id}:${dimension.key}` },
              visibleTo:
                effective?.basis === 'external' && !teamSeesExternal ? ADVISORY_ONLY : EVERYONE,
              title: `Reifegrad ${dimension.name}`,
              text: next
                ? `Stufe ${level} „${current?.title ?? ''}“; für Stufe ${next.level} „${next.title}“ fehlt: ${next.criteria.join('; ')}`
                : `Stufe ${level} „${current?.title ?? ''}“ (höchste Stufe)`,
            },
          ]
        })
      }
      return []
    },
  })
})
