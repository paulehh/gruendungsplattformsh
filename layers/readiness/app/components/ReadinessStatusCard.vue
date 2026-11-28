<script setup lang="ts">
import type { NextStep } from '#layers/readiness/shared/logic'
import { countRated } from '#layers/readiness/shared/logic'
import type {
  AssessmentDto,
  AssessmentKind,
  ModelDimensionDto,
  RoundDto,
  TeamReadinessDto,
} from '#layers/readiness/shared/types'

/**
 * "What happens next?" for the current assessment round: one clear call to
 * action for the viewer's side plus the state of both assessments.
 */
const props = defineProps<{
  teamId: string
  latest: RoundDto | null
  step: NextStep
  side: 'team' | 'advisory'
  dimensions: ModelDimensionDto[]
  permissions: TeamReadinessDto['permissions']
}>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const pending = ref(false)

const ownKind = computed<AssessmentKind>(() => (props.side === 'team' ? 'self' : 'external'))
const mayAssess = computed(() =>
  props.side === 'team' ? props.permissions.canSelfAssess : props.permissions.canExternalAssess,
)
const isContinue = computed(
  () => props.step === 'continue_self' || props.step === 'continue_external',
)
const isWaiting = computed(
  () => props.step === 'wait_for_external' || props.step === 'wait_for_self',
)
const showAction = computed(() => mayAssess.value && !isWaiting.value)
const selfSubmitted = computed(
  () => props.latest?.status === 'open' && props.latest.self?.status === 'submitted',
)

/** Text variant: the advisory start text depends on whether the team has already submitted. */
const textKey = computed(() =>
  props.step === 'start_external' && selfSubmitted.value ? 'start_external_ready' : props.step,
)

function stateOf(assessment: AssessmentDto | null | undefined): string {
  if (!assessment) return t('readiness.status.state.none')
  if (assessment.status === 'submitted') {
    return t('readiness.status.state.submitted', {
      date: format.date(assessment.submittedAt ?? assessment.updatedAt),
    })
  }
  return assessment.visible
    ? t('readiness.status.state.draftProgress', {
        done: countRated(props.dimensions, assessment.ratings),
        total: props.dimensions.length,
      })
    : t('readiness.status.state.draft')
}

async function start() {
  pending.value = true
  try {
    const started = await $fetch<{ assessmentId: string }>(
      `/api/readiness/teams/${props.teamId}/assessments`,
      {
        method: 'POST',
        body: { kind: ownKind.value },
      },
    )
    await navigateTo(`/reifegrad/${props.teamId}/bewertung/${started.assessmentId}`)
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    pending.value = false
  }
}

async function closeRound() {
  if (!props.latest || !window.confirm(t('readiness.status.closeConfirm'))) return
  pending.value = true
  try {
    await $fetch(`/api/readiness/rounds/${props.latest.id}/close`, { method: 'POST' })
    toast.success(t('readiness.status.closed'))
    emit('changed')
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UiCard
    :title="t(`readiness.status.title.${step}`)"
    :preline="
      latest
        ? `${latest.title} · ${t(`readiness.roundStatus.${latest.status}`)}`
        : t('readiness.status.noRound')
    "
  >
    <p class="kern-body">{{ t(`readiness.status.text.${textKey}`) }}</p>

    <ul v-if="latest" class="ui-plain-list rd-status__list">
      <li class="kern-body">
        <strong>{{ t('readiness.kind.self') }}:</strong> {{ stateOf(latest.self) }}
      </li>
      <li class="kern-body">
        <strong>{{ t('readiness.kind.external') }}:</strong> {{ stateOf(latest.external) }}
      </li>
    </ul>

    <template
      v-if="showAction || (step === 'wait_for_self' && permissions.canManageRounds)"
      #footer
    >
      <UiButton
        v-if="showAction"
        :variant="step === 'start_new_round' ? 'secondary' : 'primary'"
        :icon="isContinue ? 'edit' : 'add'"
        :loading="pending"
        @click="start"
      >
        {{ t(`readiness.status.action.${step}.${ownKind}`) }}
      </UiButton>
      <UiButton
        v-if="step === 'wait_for_self' && permissions.canManageRounds"
        variant="secondary"
        :loading="pending"
        @click="closeRound"
      >
        {{ t('readiness.status.closeRound') }}
      </UiButton>
    </template>
  </UiCard>
</template>
