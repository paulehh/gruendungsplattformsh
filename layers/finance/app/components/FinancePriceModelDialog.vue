<script setup lang="ts">
import { bpToInput, centsToInput, parseEuro, parsePercent } from '#layers/finance/shared/money'
import type { PricingMethod } from '#layers/finance/shared/pricing'
import { calculatePrice, PRICING_METHODS, VAT_RATES } from '#layers/finance/shared/pricing'
import type { FinancePriceModelDto } from '#layers/finance/shared/schemas'
import { FINANCE_MAX_ASSUMPTIONS, FINANCE_MAX_COST_ITEMS } from '#layers/finance/shared/schemas'

/** Create or edit a price calculation; the result updates while typing. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  teamId: string
  /** Edit this price model; omit to create one. */
  model?: FinancePriceModelDto | null
}>()
const emit = defineEmits<{ saved: [model: FinancePriceModelDto] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()
const formEl = ref<HTMLFormElement | null>(null)

interface CostRow {
  key: number
  label: string
  amount: string
  labelError: string | null
  amountError: string | null
}
let counter = 0
const costRow = (label = '', amount = ''): CostRow => ({
  key: ++counter,
  label,
  amount,
  labelError: null,
  amountError: null,
})

const form = reactive({
  name: '',
  unit: '',
  method: 'markup' as string,
  rate: '',
  price: '',
  vat: '1900',
  fixedCosts: '',
  assumptions: '',
})
const costs = ref<CostRow[]>([])
const errors = reactive<Record<'name' | 'rate' | 'price' | 'fixedCosts', string | null>>({
  name: null,
  rate: null,
  price: null,
  fixedCosts: null,
})
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  const current = props.model
  Object.assign(form, {
    name: current?.name ?? '',
    unit: current?.unit ?? '',
    method: current?.method ?? 'markup',
    rate: current && current.method !== 'price' ? bpToInput(current.rateBp) : '',
    price: current?.priceCents != null ? centsToInput(current.priceCents) : '',
    vat: String(current?.vatBp ?? 1900),
    fixedCosts: current?.fixedCostsCents != null ? centsToInput(current.fixedCostsCents) : '',
    assumptions: current?.assumptions.join('\n') ?? '',
  })
  costs.value = current?.costItems.length
    ? current.costItems.map((item) => costRow(item.label, centsToInput(item.amountCents)))
    : [costRow()]
  Object.assign(errors, { name: null, rate: null, price: null, fixedCosts: null })
  formError.value = null
})

const methodOptions = computed(() =>
  PRICING_METHODS.map((value) => ({ value, label: t(`finance.prices.methods.${value}`) })),
)
const vatOptions = computed(() =>
  VAT_RATES.map((value) => ({ value: String(value), label: t(`finance.prices.vat.${value}`) })),
)

const assumptionList = computed(() =>
  form.assumptions
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean),
)

/** Live result: invalid fields count as empty until they are fixed. */
const preview = computed(() => {
  const method = form.method as PricingMethod
  return calculatePrice({
    costItems: costs.value.map((row) => ({ amountCents: parseEuro(row.amount) ?? 0 })),
    method,
    rateBp: Math.max(0, parsePercent(form.rate) ?? 0),
    priceCents: parseEuro(form.price),
    vatBp: Number(form.vat),
    fixedCostsCents: form.fixedCosts.trim() ? parseEuro(form.fixedCosts) : null,
  })
})
const marginTooHigh = computed(
  () => form.method === 'margin' && (parsePercent(form.rate) ?? 0) >= 10_000,
)

function addCost() {
  costs.value.push(costRow())
  nextTick(() => {
    const rows = formEl.value?.querySelectorAll<HTMLElement>('[data-cost-row]')
    rows?.[rows.length - 1]?.querySelector('input')?.focus()
  })
}
function removeCost(index: number) {
  costs.value.splice(index, 1)
  nextTick(() => formEl.value?.querySelector<HTMLElement>('[data-add-cost]')?.focus())
}

function validate(): boolean {
  errors.name = form.name.trim() ? null : t('finance.prices.errors.name')
  for (const row of costs.value) {
    const empty = !row.label.trim() && !row.amount.trim()
    row.labelError = empty || row.label.trim() ? null : t('finance.prices.errors.costLabel')
    const cents = parseEuro(row.amount)
    row.amountError =
      empty || (cents !== null && cents >= 0) ? null : t('finance.errors.amountPositive')
  }
  const rate = parsePercent(form.rate)
  errors.rate =
    form.method === 'price'
      ? null
      : rate === null || rate < 0
        ? t('finance.errors.percent')
        : marginTooHigh.value
          ? t('finance.prices.errors.marginTooHigh')
          : null
  const price = parseEuro(form.price)
  errors.price =
    form.method !== 'price' || (price !== null && price >= 0)
      ? null
      : t('finance.errors.amountPositive')
  const fixed = form.fixedCosts.trim() ? parseEuro(form.fixedCosts) : 0
  errors.fixedCosts = fixed !== null && fixed >= 0 ? null : t('finance.errors.amountPositive')
  return (
    !errors.name &&
    !errors.rate &&
    !errors.price &&
    !errors.fixedCosts &&
    costs.value.every((row) => !row.labelError && !row.amountError)
  )
}

async function submit() {
  if (!validate()) {
    await nextTick()
    formEl.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  saving.value = true
  formError.value = null
  const body = {
    name: form.name,
    unit: form.unit,
    costItems: costs.value
      .filter((row) => row.label.trim() || row.amount.trim())
      .map((row) => ({ label: row.label, amountCents: parseEuro(row.amount)! })),
    method: form.method,
    rateBp: form.method === 'price' ? 0 : parsePercent(form.rate)!,
    priceCents: form.method === 'price' ? parseEuro(form.price) : null,
    vatBp: Number(form.vat),
    fixedCostsCents: form.fixedCosts.trim() ? parseEuro(form.fixedCosts) : null,
    assumptions: assumptionList.value.slice(0, FINANCE_MAX_ASSUMPTIONS),
  }
  try {
    const saved = props.model
      ? await $fetch<FinancePriceModelDto>(`/api/finance/prices/${props.model.id}`, {
          method: 'PATCH',
          body,
        })
      : await $fetch<FinancePriceModelDto>(`/api/finance/teams/${props.teamId}/prices`, {
          method: 'POST',
          body,
        })
    toast.success(
      props.model
        ? t('finance.prices.saved', { name: saved.name })
        : t('finance.prices.created', { name: saved.name }),
    )
    open.value = false
    emit('saved', saved)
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
    wide
    :title="model ? t('finance.prices.editTitle') : t('finance.prices.createTitle')"
  >
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" ref="formEl" class="ui-form" novalidate @submit.prevent="submit">
      <UiInput
        v-model="form.name"
        :label="t('finance.prices.fields.name')"
        :hint="t('finance.prices.fields.nameHint')"
        :error="errors.name"
        :maxlength="120"
        autocomplete="off"
        required
      />
      <UiInput
        v-model="form.unit"
        :label="t('finance.prices.fields.unit')"
        :hint="t('finance.prices.fields.unitHint')"
        :maxlength="60"
        autocomplete="off"
      />

      <fieldset class="kern-fieldset">
        <legend class="kern-label">{{ t('finance.prices.fields.costs') }}</legend>
        <div class="kern-hint">{{ t('finance.prices.fields.costsHint') }}</div>
        <div class="kern-fieldset__body ui-stack ui-stack--sm">
          <fieldset v-for="(row, index) in costs" :key="row.key" class="fin-cost-row" data-cost-row>
            <legend class="kern-sr-only">
              {{ t('finance.prices.fields.costGroup', { n: index + 1 }) }}
            </legend>
            <UiInput
              v-model="row.label"
              :label="t('finance.prices.fields.costLabel')"
              :error="row.labelError"
              :maxlength="120"
              autocomplete="off"
              hide-optional
            />
            <UiInput
              v-model="row.amount"
              :label="t('finance.prices.fields.costAmount')"
              :error="row.amountError"
              inputmode="decimal"
              autocomplete="off"
              hide-optional
            />
            <UiButton variant="tertiary" icon="delete" icon-only @click="removeCost(index)">
              {{ t('finance.prices.removeCost', { n: index + 1 }) }}
            </UiButton>
          </fieldset>
          <div>
            <UiButton
              variant="secondary"
              icon="add"
              data-add-cost
              :disabled="costs.length >= FINANCE_MAX_COST_ITEMS"
              @click="addCost"
            >
              {{ t('finance.prices.addCost') }}
            </UiButton>
          </div>
        </div>
      </fieldset>

      <UiSelect
        v-model="form.method"
        :label="t('finance.prices.fields.method')"
        :options="methodOptions"
        :hint="t(`finance.prices.methodHints.${form.method}`)"
        required
      />
      <UiInput
        v-if="form.method !== 'price'"
        v-model="form.rate"
        :label="
          form.method === 'margin'
            ? t('finance.prices.fields.margin')
            : t('finance.prices.fields.markup')
        "
        :error="errors.rate"
        inputmode="decimal"
        autocomplete="off"
        required
      />
      <UiInput
        v-else
        v-model="form.price"
        :label="t('finance.prices.fields.price')"
        :error="errors.price"
        inputmode="decimal"
        autocomplete="off"
        required
      />
      <UiSelect
        v-model="form.vat"
        :label="t('finance.prices.fields.vat')"
        :options="vatOptions"
        :hint="t('finance.prices.fields.vatHint')"
        required
      />
      <UiInput
        v-model="form.fixedCosts"
        :label="t('finance.prices.fields.fixedCosts')"
        :hint="t('finance.prices.fields.fixedCostsHint')"
        :error="errors.fixedCosts"
        inputmode="decimal"
        autocomplete="off"
      />
      <UiTextarea
        v-model="form.assumptions"
        :label="t('finance.prices.fields.assumptions')"
        :hint="t('finance.prices.fields.assumptionsHint', { max: FINANCE_MAX_ASSUMPTIONS })"
        :rows="4"
      />

      <section class="fin-result" :aria-labelledby="`${formId}-result`">
        <h3 :id="`${formId}-result`" class="kern-title kern-title--small">
          {{ t('finance.prices.result') }}
        </h3>
        <FinancePriceFigures :calculation="preview" :vat-bp="Number(form.vat)" />
      </section>
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">
        {{ t('ui.actions.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
