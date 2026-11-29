<script setup lang="ts">
import { bpToInput, centsToInput, parseEuro, parsePercent } from '#layers/finance/shared/money'
import type { LineKind, LineSource } from '#layers/finance/shared/plan'
import {
  GROWTH_PERIODS,
  LINE_INTERVALS,
  LINE_KINDS,
  LINE_SOURCE_TYPES,
  lineValues,
  MONTHS_PER_YEAR,
  planMonths,
} from '#layers/finance/shared/plan'
import { calculatePrice } from '#layers/finance/shared/pricing'
import type {
  FinanceLineDto,
  FinancePlanDto,
  FinancePriceModelDto,
} from '#layers/finance/shared/schemas'
import { FINANCE_MAX_UNITS } from '#layers/finance/shared/schemas'

/** Create or edit a line of the plan; a preview shows its yearly sums while typing. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  teamId: string
  plan: FinancePlanDto
  priceModels: FinancePriceModelDto[]
  /** Kind of a new line (the section it was added from). */
  kind?: LineKind
  /** Edit this line; omit to create one. */
  line?: FinanceLineDto | null
}>()
const emit = defineEmits<{ saved: []; deleted: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const fmt = useFinanceFormat()
const formId = useId()
const formEl = ref<HTMLFormElement | null>(null)

const months = computed(() => planMonths(props.plan))

const form = reactive({
  kind: 'revenue' as string,
  label: '',
  type: 'recurring' as string,
  amount: '',
  interval: '1',
  from: '0',
  to: '',
  growth: '0',
  growthPer: 'month' as string,
  month: '0',
  priceModelId: '',
  units: '',
  manualYear: '0',
  note: '',
})
const manual = ref<string[]>([])
type ErrorKey = 'label' | 'amount' | 'growth' | 'to' | 'priceModelId' | 'units'
const errors = reactive<Record<ErrorKey, string | null>>({
  label: null,
  amount: null,
  growth: null,
  to: null,
  priceModelId: null,
  units: null,
})
const manualErrors = ref<Array<string | null>>([])
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  const line = props.line
  const source = line?.source
  manual.value = Array.from({ length: props.plan.months }, () => '')
  manualErrors.value = manual.value.map(() => null)
  Object.assign(form, {
    kind: line?.kind ?? props.kind ?? 'revenue',
    label: line?.label ?? '',
    type: source?.type ?? 'recurring',
    amount: source && 'amountCents' in source ? centsToInput(source.amountCents) : '',
    interval: source?.type === 'recurring' ? String(source.interval) : '1',
    from: source && 'from' in source ? String(source.from) : '0',
    to: source && 'to' in source && source.to !== null ? String(source.to) : '',
    growth: source && 'growthBp' in source ? bpToInput(source.growthBp) : '0',
    growthPer: source && 'growthPer' in source ? source.growthPer : 'month',
    month: source?.type === 'once' ? String(source.month) : '0',
    priceModelId: line?.priceModelId ?? props.priceModels[0]?.id ?? '',
    units: source?.type === 'units' ? String(source.units) : '',
    manualYear: '0',
    note: line?.note ?? '',
  })
  if (source?.type === 'manual') {
    source.values.forEach((value, index) => {
      if (index < manual.value.length) manual.value[index] = value ? centsToInput(value) : ''
    })
  }
  Object.assign(errors, {
    label: null,
    amount: null,
    growth: null,
    to: null,
    priceModelId: null,
    units: null,
  })
  formError.value = null
})

const kindOptions = computed(() =>
  LINE_KINDS.map((value) => ({ value, label: t(`finance.kinds.${value}`) })),
)
const quantityAllowed = computed(() => form.kind === 'revenue' || form.kind === 'cost')
const typeOptions = computed(() =>
  LINE_SOURCE_TYPES.filter((value) => value !== 'units' || quantityAllowed.value).map((value) => ({
    value,
    label: t(`finance.lines.types.${value}`),
    disabled: value === 'units' && props.priceModels.length === 0,
  })),
)
watch(quantityAllowed, (allowed) => {
  if (!allowed && form.type === 'units') form.type = 'recurring'
})
const intervalOptions = computed(() =>
  LINE_INTERVALS.map((value) => ({
    value: String(value),
    label: t(`finance.lines.intervals.${value}`),
  })),
)
const growthOptions = computed(() =>
  GROWTH_PERIODS.map((value) => ({ value, label: t(`finance.lines.growthPer.${value}`) })),
)
const monthOptions = computed(() =>
  months.value.map((key, index) => ({ value: String(index), label: fmt.monthLong(key) })),
)
const yearOptions = computed(() =>
  Array.from({ length: props.plan.months / MONTHS_PER_YEAR }, (_, index) => ({
    value: String(index),
    label: t('finance.plan.yearN', { n: index + 1 }),
  })),
)
const modelOptions = computed(() =>
  props.priceModels.map((model) => ({ value: model.id, label: model.name })),
)
const manualMonths = computed(() => {
  const start = Number(form.manualYear) * MONTHS_PER_YEAR
  return months.value
    .slice(start, start + MONTHS_PER_YEAR)
    .map((key, offset) => ({ key, index: start + offset }))
})
const selectedModel = computed(() =>
  props.priceModels.find((model) => model.id === form.priceModelId),
)

/** The source as the API expects it; `null` while a field cannot be read. */
const source = computed<LineSource | null>(() => {
  const growthBp = parsePercent(form.growth || '0')
  const range = {
    from: Number(form.from),
    to: form.to === '' ? null : Number(form.to),
    growthBp: growthBp ?? 0,
    growthPer: form.growthPer as 'month' | 'year',
  }
  switch (form.type) {
    case 'recurring': {
      const amountCents = parseEuro(form.amount)
      if (amountCents === null) return null
      return { type: 'recurring', amountCents, interval: Number(form.interval) as 1, ...range }
    }
    case 'once': {
      const amountCents = parseEuro(form.amount)
      if (amountCents === null) return null
      return { type: 'once', amountCents, month: Number(form.month) }
    }
    case 'units': {
      const units = Number(form.units)
      if (!/^\d+$/.test(form.units.trim())) return null
      return { type: 'units', units, ...range }
    }
    default: {
      const values = manual.value.map((value) => (value.trim() ? parseEuro(value) : 0))
      if (values.some((value) => value === null)) return null
      // Trailing zeros are not stored.
      let last = values.length
      while (last > 0 && values[last - 1] === 0) last--
      return { type: 'manual', values: values.slice(0, last) as number[] }
    }
  }
})

const preview = computed(() => {
  if (!source.value) return null
  const model = selectedModel.value ? calculatePrice(selectedModel.value) : null
  const unitAmount = model
    ? form.kind === 'revenue'
      ? model.netPriceCents
      : model.unitCostCents
    : 0
  const values = lineValues(source.value, props.plan.months, unitAmount)
  return yearOptions.value.map((year, index) => ({
    label: year.label,
    total: values
      .slice(index * MONTHS_PER_YEAR, (index + 1) * MONTHS_PER_YEAR)
      .reduce((sum, value) => sum + value, 0),
  }))
})

function validate(): boolean {
  const negativeAllowed = form.kind === 'funding'
  const amountError = (text: string, required: boolean) => {
    if (!text.trim()) return required ? t('finance.errors.amount') : null
    const cents = parseEuro(text)
    if (cents === null) return t('finance.errors.amount')
    if (cents < 0 && !negativeAllowed) return t('finance.errors.amountPositive')
    return null
  }
  errors.label = form.label.trim() ? null : t('finance.lines.errors.label')
  errors.amount =
    form.type === 'recurring' || form.type === 'once' ? amountError(form.amount, true) : null
  const growth = parsePercent(form.growth || '0')
  errors.growth =
    form.type === 'recurring' || form.type === 'units'
      ? growth === null || growth < -5000 || growth > 10_000
        ? t('finance.lines.errors.growth')
        : null
      : null
  errors.to =
    (form.type === 'recurring' || form.type === 'units') &&
    form.to !== '' &&
    Number(form.to) < Number(form.from)
      ? t('finance.lines.errors.to')
      : null
  errors.priceModelId =
    form.type === 'units' && !form.priceModelId ? t('finance.lines.errors.priceModel') : null
  errors.units =
    form.type === 'units' &&
    (!/^\d+$/.test(form.units.trim()) || Number(form.units) > FINANCE_MAX_UNITS)
      ? t('finance.lines.errors.units')
      : null
  manualErrors.value =
    form.type === 'manual' ? manual.value.map((value) => amountError(value, false)) : []
  const firstManual = manualErrors.value.findIndex(Boolean)
  if (firstManual >= 0) form.manualYear = String(Math.floor(firstManual / MONTHS_PER_YEAR))
  return Object.values(errors).every((value) => !value) && firstManual < 0
}

async function submit() {
  if (!validate() || !source.value) {
    await nextTick()
    formEl.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  saving.value = true
  formError.value = null
  const body = {
    label: form.label,
    source: source.value,
    priceModelId: form.type === 'units' ? form.priceModelId : null,
    note: form.note,
  }
  try {
    if (props.line) {
      await $fetch(`/api/finance/lines/${props.line.id}`, { method: 'PATCH', body })
    } else {
      await $fetch(`/api/finance/teams/${props.teamId}/lines`, {
        method: 'POST',
        body: { ...body, kind: form.kind },
      })
    }
    toast.success(
      t(props.line ? 'finance.lines.saved' : 'finance.lines.created', { label: form.label.trim() }),
    )
    open.value = false
    emit('saved')
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!props.line) return
  if (!window.confirm(t('finance.lines.deleteConfirm', { label: props.line.label }))) return
  try {
    await $fetch(`/api/finance/lines/${props.line.id}`, { method: 'DELETE' })
    toast.success(t('finance.lines.deleted', { label: props.line.label }))
    open.value = false
    emit('deleted')
  } catch (error) {
    formError.value = apiError(error)
  }
}
</script>

<template>
  <UiDialog
    v-model:open="open"
    wide
    :title="line ? t('finance.lines.editTitle') : t('finance.lines.createTitle')"
  >
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" ref="formEl" class="ui-form" novalidate @submit.prevent="submit">
      <UiSelect
        v-if="!line"
        v-model="form.kind"
        :label="t('finance.lines.fields.kind')"
        :options="kindOptions"
        required
      />
      <p v-else class="kern-body">
        {{ t('finance.lines.fields.kindFixed', { kind: t(`finance.kinds.${form.kind}`) }) }}
      </p>
      <UiInput
        v-model="form.label"
        :label="t('finance.lines.fields.label')"
        :hint="t(`finance.lines.labelHints.${form.kind}`)"
        :error="errors.label"
        :maxlength="120"
        autocomplete="off"
        required
      />
      <UiSelect
        v-model="form.type"
        :label="t('finance.lines.fields.type')"
        :options="typeOptions"
        :hint="
          quantityAllowed && priceModels.length === 0
            ? t('finance.lines.fields.typeHintNoModels')
            : undefined
        "
        required
      />

      <template v-if="form.type === 'recurring' || form.type === 'once'">
        <UiInput
          v-model="form.amount"
          :label="
            form.type === 'recurring'
              ? t('finance.lines.fields.amountRecurring')
              : t('finance.lines.fields.amount')
          "
          :hint="form.kind === 'funding' ? t('finance.lines.fields.amountFundingHint') : undefined"
          :error="errors.amount"
          inputmode="decimal"
          autocomplete="off"
          required
        />
      </template>
      <UiSelect
        v-if="form.type === 'recurring'"
        v-model="form.interval"
        :label="t('finance.lines.fields.interval')"
        :options="intervalOptions"
        required
      />
      <UiSelect
        v-if="form.type === 'once'"
        v-model="form.month"
        :label="t('finance.lines.fields.month')"
        :options="monthOptions"
        required
      />

      <template v-if="form.type === 'units'">
        <UiSelect
          v-model="form.priceModelId"
          :label="t('finance.lines.fields.priceModel')"
          :hint="
            form.kind === 'revenue'
              ? t('finance.lines.fields.priceModelRevenue')
              : t('finance.lines.fields.priceModelCost')
          "
          :options="modelOptions"
          :error="errors.priceModelId"
          required
        />
        <UiInput
          v-model="form.units"
          :label="
            t('finance.lines.fields.units', {
              unit: selectedModel?.unit || t('finance.lines.describe.unitFallback'),
            })
          "
          :error="errors.units"
          inputmode="numeric"
          autocomplete="off"
          required
        />
      </template>

      <template v-if="form.type === 'recurring' || form.type === 'units'">
        <UiSelect
          v-model="form.from"
          :label="t('finance.lines.fields.from')"
          :options="monthOptions"
          required
        />
        <UiSelect
          v-model="form.to"
          :label="t('finance.lines.fields.to')"
          :options="monthOptions"
          :placeholder="t('finance.lines.fields.toEnd')"
          :error="errors.to"
          hide-optional
        />
        <div class="kern-fieldset__body kern-fieldset__body--horizontal">
          <UiInput
            v-model="form.growth"
            :label="t('finance.lines.fields.growth')"
            :hint="t('finance.lines.fields.growthHint')"
            :error="errors.growth"
            inputmode="decimal"
            autocomplete="off"
            hide-optional
          />
          <UiSelect
            v-model="form.growthPer"
            :label="t('finance.lines.fields.growthPer')"
            :options="growthOptions"
            required
          />
        </div>
      </template>

      <fieldset v-if="form.type === 'manual'" class="kern-fieldset">
        <legend class="kern-label">{{ t('finance.lines.fields.manual') }}</legend>
        <div class="kern-hint">{{ t('finance.lines.fields.manualHint') }}</div>
        <div class="kern-fieldset__body ui-stack">
          <UiSelect
            v-model="form.manualYear"
            :label="t('finance.lines.fields.manualYear')"
            :options="yearOptions"
            required
          />
          <div class="fin-month-grid">
            <UiInput
              v-for="entry in manualMonths"
              :key="entry.key"
              v-model="manual[entry.index]"
              :label="fmt.monthLong(entry.key)"
              :error="manualErrors[entry.index]"
              inputmode="decimal"
              autocomplete="off"
              hide-optional
            />
          </div>
        </div>
      </fieldset>

      <UiTextarea
        v-model="form.note"
        :label="t('finance.lines.fields.note')"
        :hint="t('finance.lines.fields.noteHint')"
        :rows="2"
        :maxlength="1000"
      />

      <section class="fin-result" :aria-labelledby="`${formId}-preview`">
        <h3 :id="`${formId}-preview`" class="kern-title kern-title--small">
          {{ t('finance.lines.preview') }}
        </h3>
        <dl v-if="preview" class="fin-figures">
          <div v-for="year in preview" :key="year.label">
            <dt>{{ year.label }}</dt>
            <dd>{{ fmt.cents(year.total) }}</dd>
          </div>
        </dl>
        <p v-else class="kern-body kern-body--small ui-muted">
          {{ t('finance.lines.previewIncomplete') }}
        </p>
      </section>
    </form>
    <template #footer>
      <UiButton v-if="line" variant="tertiary" icon="delete" @click="remove">
        {{ t('ui.actions.delete') }}
      </UiButton>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">
        {{ t('ui.actions.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
