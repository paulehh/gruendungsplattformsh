import { buildHistory, compareAssessments, nextStep } from '#layers/readiness/shared/logic'
import type { AssessmentDto, RatingDto, TeamReadinessDto } from '#layers/readiness/shared/types'

/** Ratings that count for comparisons: submitted and visible to the viewer. */
export function comparableRatings(
  assessment: AssessmentDto | null | undefined,
): RatingDto[] | undefined {
  return assessment && assessment.status === 'submitted' && assessment.visible
    ? assessment.ratings
    : undefined
}

/** Loads a team's readiness data and derives comparison, history and the next step. */
export async function useTeamReadiness(teamId: MaybeRefOrGetter<string>) {
  const { isAdvisoryTeam } = usePermissions()
  const { data, refresh, error } = await useFetch<TeamReadinessDto>(
    () => `/api/readiness/teams/${toValue(teamId)}`,
  )

  const rounds = computed(() => data.value?.rounds ?? [])
  const dimensions = computed(() => data.value?.model.dimensions ?? [])
  const side = computed(() => (isAdvisoryTeam.value ? 'advisory' : 'team') as 'advisory' | 'team')
  const latest = computed(() => rounds.value[0] ?? null)
  const step = computed(() => nextStep(latest.value, side.value))

  /** Rounds that have at least one assessment the viewer may compare. */
  const comparableRounds = computed(() =>
    rounds.value.filter(
      (round) => comparableRatings(round.self) || comparableRatings(round.external),
    ),
  )
  const selectedRoundId = ref<string | null>(null)
  const selectedRound = computed(
    () =>
      comparableRounds.value.find((round) => round.id === selectedRoundId.value) ??
      comparableRounds.value[0] ??
      null,
  )
  const comparison = computed(() =>
    selectedRound.value
      ? compareAssessments(
          dimensions.value,
          comparableRatings(selectedRound.value.self),
          comparableRatings(selectedRound.value.external),
        )
      : null,
  )
  const history = computed(() => buildHistory(dimensions.value, rounds.value))

  return {
    data,
    refresh,
    error,
    rounds,
    dimensions,
    side,
    latest,
    step,
    comparableRounds,
    selectedRoundId,
    selectedRound,
    comparison,
    history,
  }
}
