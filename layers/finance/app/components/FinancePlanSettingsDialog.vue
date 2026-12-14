<script setup lang="ts">
import { centsToInput, parseEuro } from '#layers/finance/shared/money'
import { addMonths, PLAN_HORIZONS } from '#layers/finance/shared/plan'
import type { FinancePlanDto } from '#layers/finance/shared/schemas'

/** Start, horizon and opening balance of the plan; creates the plan on first save. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ teamId: string; plan: FinancePlanDto | null }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const format = useFormat()
const formId = useId()

const form = reactive({ month: '01', year: '2027', months: '36', opening: '0' })
const openingError = ref<string | null>(null)
const formError = ref<string | null>(null)
const saving = ref(false)

const thisYear = computed(() => Number(format.today().slice(0, 4)))

watch(open, (isOpen) => {
  if (!isOpen) return
  // A new plan starts next month.
  const start = props.plan?.startMonth ?? addMonths(format.today().slice(0, 7), 1)
  Object.assign(form, {
    year: start.slice(0, 4),
    month: start.slice(5, 7),
    months: String(props.plan?.months ?? 36),
    opening: centsToInput(props.plan?.openingBalanceCents ?? 0),
  })
  openingError.value = null
  formError.value = null
})

const monthOptions = computed(() => {
  const monthNames = new Intl.DateTimeFormat(format.tag(), { month: 'long', timeZone: 'UTC' })
  return Array.from({ length: 12 }, (_, index) => {
    const value = String(index + 1).padStart(2, '0')
    return { value, label: monthNames.format(new Date(`2000-${value}-01T00:00:00Z`)) }
  })
})
const yearOptions = computed(() => {
  const years = new Set<number>()
  for (let year = thisYear.value - 2; year <= thisYear.value + 5; year++) years.add(year)
  if (props.plan) years.add(Number(props.plan.startMonth.slice(0, 4)))
  return [...years].sort().map((year) => ({ value: String(year), label: String(year) }))
})
const horizonOptions = computed(() =>
  PLAN_HORIZONS.map((months) => ({
    value: String(months),
    label: t('finance.plan.horizonYears', { years: months / 12 }),
  })),
)

async function submit() {
  const opening = parseEuro(form.opening)
  openingError.value = opening === null || opening < 0 ? t('finance.errors.amountPositive') : null
  if (openingError.value) return
  saving.value = true
  formError.value = null
  try {
    await $fetch(`/api/finance/teams/${props.teamId}/plan`, {
      method: 'PUT',
      body: {
        startMonth: `${form.year}-${form.month}`,
        months: Number(form.months),
        openingBalanceCents: opening,
      },
    })
    toast.success(props.plan ? t('finance.plan.settingsSaved') : t('finance.plan.created'))
    open.value = false
    emit('saved')
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog
    v-model:open="open"
    :title="plan ? t('finance.plan.settingsTitle') : t('finance.plan.start')"
  >
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <fieldset class="kern-fieldset">
        <legend class="kern-label">{{ t('finance.plan.fields.start') }}</legend>
        <div class="kern-hint">{{ t('finance.plan.fields.startHint') }}</div>
        <div class="kern-fieldset__body kern-fieldset__body--horizontal">
          <UiSelect
            v-model="form.month"
            :label="t('finance.plan.fields.month')"
            :options="monthOptions"
            required
          />
          <UiSelect
            v-model="form.year"
            :label="t('finance.plan.fields.year')"
            :options="yearOptions"
            required
          />
        </div>
      </fieldset>
      <UiSelect
        v-model="form.months"
        :label="t('finance.plan.fields.horizon')"
        :options="horizonOptions"
        :hint="plan ? t('finance.plan.fields.horizonHint') : undefined"
        required
      />
      <UiInput
        v-model="form.opening"
        :label="t('finance.plan.fields.opening')"
        :hint="t('finance.plan.fields.openingHint')"
        :error="openingError"
        inputmode="decimal"
        autocomplete="off"
        required
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">
        {{ t('ui.actions.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
