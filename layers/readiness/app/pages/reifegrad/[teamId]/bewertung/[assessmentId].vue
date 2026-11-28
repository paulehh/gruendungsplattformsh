<script setup lang="ts">
import { validateForSubmit } from '#layers/readiness/shared/logic'
import type { AssessmentFormDto, RatingDto } from '#layers/readiness/shared/types'

definePageMeta({ module: 'readiness', access: 'readiness.status.read' })

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const teamId = String(route.params.teamId)
const assessmentId = String(route.params.assessmentId)

const { data: form, error } = await useFetch<AssessmentFormDto>(
  `/api/readiness/assessments/${assessmentId}`,
)
if (error.value || !form.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 404, fatal: true })
}

const dimensions = computed(() => form.value!.model.dimensions)
const kind = computed(() => form.value!.assessment.kind)
const editable = computed(() => form.value!.editable)
useHead({ title: () => t(`readiness.wizard.title.${kind.value}`) })

// Working copy of the ratings; saved step by step.
const ratings = reactive<Record<string, RatingDto>>({})
for (const dimension of dimensions.value) {
  const existing = form.value!.assessment.ratings.find(
    (rating) => rating.dimensionId === dimension.id,
  )
  ratings[dimension.id] = {
    dimensionId: dimension.id,
    level: existing?.level ?? null,
    rationale: existing?.rationale ?? '',
    evidence: existing?.evidence ?? '',
  }
}
const ratingList = computed(() => dimensions.value.map((dimension) => ratings[dimension.id]!))
const issues = computed(() => validateForSubmit(dimensions.value, ratingList.value))
const openDimensions = computed(() =>
  dimensions.value.filter((dimension) => issues.value[dimension.id]),
)

const stepCount = computed(() => dimensions.value.length + 1)
const stepIndex = computed(() => {
  const raw = Number(route.query.schritt ?? 1)
  return Number.isInteger(raw) && raw >= 1 && raw <= stepCount.value ? raw - 1 : 0
})
const current = computed(() => dimensions.value[stepIndex.value] ?? null)
const currentRating = computed(() => (current.value ? ratings[current.value.id]! : null))
const selfRating = computed(() =>
  current.value
    ? (form.value!.counterpart?.ratings.find(
        (rating) => rating.dimensionId === current.value!.id,
      ) ?? null)
    : null,
)
function selfLevelOf(dimensionId: string): number | null {
  return (
    form.value!.counterpart?.ratings.find((rating) => rating.dimensionId === dimensionId)?.level ??
    null
  )
}
function levelTitle(dimensionId: string, level: number | null): string {
  if (level === null) return ''
  return (
    dimensions.value.find((d) => d.id === dimensionId)?.levels.find((l) => l.level === level)
      ?.title ?? ''
  )
}

const saving = ref(false)
const submitting = ref(false)
const heading = ref<HTMLElement | null>(null)

async function saveDimension(dimensionId: string): Promise<boolean> {
  if (!editable.value) return true
  saving.value = true
  try {
    await $fetch(`/api/readiness/assessments/${assessmentId}/ratings`, {
      method: 'PUT',
      body: { ratings: [ratings[dimensionId]] },
    })
    return true
  } catch (failure) {
    toast.error(apiError(failure))
    return false
  } finally {
    saving.value = false
  }
}

async function goTo(index: number) {
  if (current.value && !(await saveDimension(current.value.id))) return
  await router.replace({ query: { ...route.query, schritt: index + 1 } })
  await nextTick()
  heading.value?.focus()
}

async function saveAndLeave() {
  if (current.value && !(await saveDimension(current.value.id))) return
  if (editable.value) toast.success(t('readiness.wizard.draftSaved'))
  await navigateTo(`/reifegrad/${teamId}`)
}

async function submit() {
  submitting.value = true
  try {
    await $fetch(`/api/readiness/assessments/${assessmentId}/ratings`, {
      method: 'PUT',
      body: { ratings: ratingList.value },
    })
    const result = await $fetch<{ roundClosed: boolean }>(
      `/api/readiness/assessments/${assessmentId}/submit`,
      {
        method: 'POST',
      },
    )
    toast.success(
      t(result.roundClosed ? 'readiness.wizard.submittedClosed' : 'readiness.wizard.submitted'),
    )
    await navigateTo(`/reifegrad/${teamId}`)
  } catch (failure) {
    toast.error(apiError(failure))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <UiPageHeader
    v-if="form"
    :title="t(`readiness.wizard.title.${kind}`)"
    :lead="t('readiness.wizard.lead', { team: form.team.name, round: form.round.title })"
    :back-to="`/reifegrad/${teamId}`"
    :back-label="t('readiness.wizard.back')"
  />

  <template v-if="form">
    <UiAlert v-if="!editable" variant="info" :title="t('readiness.wizard.readOnly.title')">
      <p class="kern-body">{{ t('readiness.wizard.readOnly.text') }}</p>
    </UiAlert>

    <nav :aria-label="t('readiness.wizard.steps')">
      <ol class="ui-plain-list rd-steps">
        <li v-for="(dimension, index) in dimensions" :key="dimension.id">
          <button
            type="button"
            class="rd-steps__step"
            :class="{ 'rd-steps__step--done': !issues[dimension.id] }"
            :aria-current="index === stepIndex ? 'step' : undefined"
            @click="goTo(index)"
          >
            <span class="rd-steps__number" aria-hidden="true">
              <UiIcon v-if="!issues[dimension.id]" name="check" size="sm" />
              <template v-else>{{ index + 1 }}</template>
            </span>
            <span>
              {{ dimension.shortName }}
              <span class="kern-sr-only">
                –
                {{
                  issues[dimension.id]
                    ? t('readiness.wizard.stepOpen')
                    : t('readiness.wizard.stepDone')
                }}
              </span>
            </span>
          </button>
        </li>
        <li>
          <button
            type="button"
            class="rd-steps__step"
            :aria-current="stepIndex === dimensions.length ? 'step' : undefined"
            @click="goTo(dimensions.length)"
          >
            <span class="rd-steps__number" aria-hidden="true"
              ><UiIcon name="send" size="sm"
            /></span>
            <span>{{ t('readiness.wizard.summary') }}</span>
          </button>
        </li>
      </ol>
    </nav>

    <!-- One dimension per step -->
    <section v-if="current && currentRating" class="ui-stack ui-stack--lg">
      <div>
        <p class="kern-preline">
          {{ t('readiness.wizard.stepOf', { step: stepIndex + 1, total: stepCount }) }}
        </p>
        <h2 ref="heading" class="kern-heading-medium" tabindex="-1">{{ current.name }}</h2>
        <p class="kern-body kern-body--muted">{{ current.description }}</p>
      </div>

      <UiCard
        v-if="kind === 'external'"
        :title="t('readiness.wizard.selfPanel.title')"
        :level="3"
        class="rd-self-panel"
      >
        <template v-if="selfRating && selfRating.level !== null">
          <p class="kern-body">
            <strong>{{ t('readiness.levelN', { n: selfRating.level }) }}</strong>
            „{{ levelTitle(current.id, selfRating.level) }}“
          </p>
          <p class="kern-body kern-body--small rd-prewrap">{{ selfRating.rationale }}</p>
          <p v-if="selfRating.evidence" class="kern-body kern-body--small rd-prewrap ui-muted">
            {{ t('readiness.fields.evidence') }}: {{ selfRating.evidence }}
          </p>
        </template>
        <p v-else class="kern-body ui-muted">{{ t('readiness.wizard.selfPanel.missing') }}</p>
      </UiCard>

      <fieldset class="kern-fieldset rd-levels">
        <legend class="kern-label">{{ t('readiness.wizard.levelLegend') }}</legend>
        <div class="kern-hint">{{ t('readiness.wizard.levelHint') }}</div>
        <div class="rd-levels__list">
          <div
            v-for="level in current.levels"
            :key="level.level"
            class="rd-level"
            :class="{ 'rd-level--selected': currentRating.level === level.level }"
          >
            <div class="kern-form-check">
              <input
                :id="`level-${current.id}-${level.level}`"
                v-model="currentRating.level"
                type="radio"
                class="kern-form-check__radio"
                :name="`level-${current.id}`"
                :value="level.level"
                :disabled="!editable"
                :aria-describedby="`level-${current.id}-${level.level}-desc`"
              />
              <label class="kern-label" :for="`level-${current.id}-${level.level}`">
                {{ t('readiness.levelN', { n: level.level }) }} · {{ level.title }}
              </label>
            </div>
            <div :id="`level-${current.id}-${level.level}-desc`" class="rd-level__body">
              <UiBadge v-if="selfRating?.level === level.level" variant="info">
                {{ t('readiness.wizard.selfMarker') }}
              </UiBadge>
              <p class="kern-body kern-body--small">{{ level.description }}</p>
              <ul v-if="level.criteria.length" class="rd-level__criteria">
                <li
                  v-for="criterion in level.criteria"
                  :key="criterion"
                  class="kern-body kern-body--small"
                >
                  {{ criterion }}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </fieldset>

      <div class="ui-form">
        <UiTextarea
          v-model="currentRating.rationale"
          :label="t('readiness.fields.rationale')"
          :hint="t(`readiness.wizard.rationaleHint.${kind}`)"
          :rows="5"
          :maxlength="4000"
          required
        />
        <UiTextarea
          v-model="currentRating.evidence"
          :label="t('readiness.fields.evidence')"
          :hint="t('readiness.wizard.evidenceHint')"
          :rows="3"
          :maxlength="4000"
        />
      </div>

      <div class="ui-row ui-row--between">
        <UiButton
          variant="secondary"
          icon="arrow-back"
          :disabled="stepIndex === 0"
          @click="goTo(stepIndex - 1)"
        >
          {{ t('ui.actions.back') }}
        </UiButton>
        <div class="ui-row">
          <UiButton variant="tertiary" icon="save" :loading="saving" @click="saveAndLeave">
            {{ editable ? t('readiness.wizard.saveAndLeave') : t('readiness.wizard.leave') }}
          </UiButton>
          <UiButton icon-right="arrow-forward" :loading="saving" @click="goTo(stepIndex + 1)">
            {{ editable ? t('readiness.wizard.saveAndNext') : t('ui.actions.next') }}
          </UiButton>
        </div>
      </div>
    </section>

    <!-- Summary and submit -->
    <section v-else class="ui-stack ui-stack--lg">
      <div>
        <p class="kern-preline">
          {{ t('readiness.wizard.stepOf', { step: stepCount, total: stepCount }) }}
        </p>
        <h2 ref="heading" class="kern-heading-medium" tabindex="-1">
          {{ t('readiness.wizard.summary') }}
        </h2>
      </div>

      <UiAlert
        v-if="editable && openDimensions.length"
        variant="warning"
        :title="
          t(
            'readiness.wizard.incomplete.title',
            { n: openDimensions.length },
            openDimensions.length,
          )
        "
      >
        <p class="kern-body">{{ t('readiness.wizard.incomplete.text') }}</p>
      </UiAlert>

      <div class="ui-table-wrap">
        <table class="kern-table">
          <caption class="kern-sr-only">
            {{
              t('readiness.wizard.summaryCaption')
            }}
          </caption>
          <thead class="kern-table__head">
            <tr class="kern-table__row">
              <th scope="col" class="kern-table__header">{{ t('readiness.dimension') }}</th>
              <th scope="col" class="kern-table__header">
                {{ t(`readiness.wizard.yourLevel.${kind}`) }}
              </th>
              <th v-if="form.counterpart" scope="col" class="kern-table__header">
                {{ t('readiness.kind.self') }}
              </th>
              <th scope="col" class="kern-table__header">{{ t('readiness.fields.rationale') }}</th>
              <th scope="col" class="kern-table__header kern-table__header--action">
                <span class="kern-sr-only">{{ t('ui.actions.edit') }}</span>
              </th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr
              v-for="(dimension, index) in dimensions"
              :key="dimension.id"
              class="kern-table__row"
            >
              <th scope="row" class="kern-table__cell">{{ dimension.name }}</th>
              <td class="kern-table__cell">
                <template v-if="ratings[dimension.id]!.level !== null">
                  {{ t('readiness.levelN', { n: ratings[dimension.id]!.level }) }} ·
                  {{ levelTitle(dimension.id, ratings[dimension.id]!.level) }}
                </template>
                <UiBadge v-else variant="warning">{{
                  t('readiness.wizard.missing.level_missing')
                }}</UiBadge>
              </td>
              <td v-if="form.counterpart" class="kern-table__cell">
                {{
                  selfLevelOf(dimension.id) === null
                    ? '–'
                    : t('readiness.levelN', { n: selfLevelOf(dimension.id) })
                }}
              </td>
              <td class="kern-table__cell">
                <UiBadge
                  v-if="issues[dimension.id]?.includes('rationale_missing')"
                  variant="warning"
                >
                  {{ t('readiness.wizard.missing.rationale_missing') }}
                </UiBadge>
                <span v-else class="kern-body kern-body--small rd-clamp">{{
                  ratings[dimension.id]!.rationale
                }}</span>
              </td>
              <td class="kern-table__cell kern-table__cell--action">
                <UiButton variant="tertiary" size="small" icon="edit" @click="goTo(index)">
                  {{ editable ? t('ui.actions.edit') : t('ui.actions.open') }}
                  <span class="kern-sr-only">: {{ dimension.name }}</span>
                </UiButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <UiAlert
        v-if="editable && !openDimensions.length"
        variant="info"
        :title="t('readiness.wizard.final.title')"
      >
        <p class="kern-body">{{ t(`readiness.wizard.final.${kind}`) }}</p>
      </UiAlert>

      <div class="ui-row ui-row--between">
        <UiButton variant="secondary" icon="arrow-back" @click="goTo(dimensions.length - 1)">
          {{ t('ui.actions.back') }}
        </UiButton>
        <div class="ui-row">
          <UiButton variant="tertiary" @click="saveAndLeave">
            {{ editable ? t('readiness.wizard.saveAndLeave') : t('readiness.wizard.leave') }}
          </UiButton>
          <UiButton
            v-if="editable && !openDimensions.length"
            icon="send"
            :loading="submitting"
            @click="submit"
          >
            {{ t(`readiness.wizard.submit.${kind}`) }}
          </UiButton>
        </div>
      </div>
    </section>
  </template>
</template>
