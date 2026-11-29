<script setup lang="ts">
import { bpToInput, parsePercent } from '#layers/finance/shared/money'
import type { ScenarioSet } from '#layers/finance/shared/plan'
import type { FinancePlanDto } from '#layers/finance/shared/schemas'

/** Adjust the cautious and the optimistic scenario against the base plan (G3). */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ teamId: string; plan: FinancePlanDto }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()
const formEl = ref<HTMLFormElement | null>(null)

const KEYS = ['cautious', 'optimistic'] as const
type Key = (typeof KEYS)[number]
type Field = 'revenue' | 'cost' | 'delay'

const form = reactive<Record<Key, Record<Field, string>>>({
  cautious: { revenue: '', cost: '', delay: '' },
  optimistic: { revenue: '', cost: '', delay: '' },
})
const errors = reactive<Record<Key, Record<Field, string | null>>>({
  cautious: { revenue: null, cost: null, delay: null },
  optimistic: { revenue: null, cost: null, delay: null },
})
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  for (const key of KEYS) {
    const params = props.plan.scenarios[key]
    form[key] = {
      revenue: bpToInput(params.revenueBp),
      cost: bpToInput(params.costBp),
      delay: String(params.delayMonths),
    }
    errors[key] = { revenue: null, cost: null, delay: null }
  }
  formError.value = null
})

function percent(text: string): number | null {
  const bp = parsePercent(text)
  return bp === null || bp < 0 || bp > 30_000 ? null : bp
}
function months(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null
  const value = Number(text)
  return value > 24 ? null : value
}

async function submit() {
  const scenarios: Partial<ScenarioSet> = {}
  for (const key of KEYS) {
    const revenueBp = percent(form[key].revenue)
    const costBp = percent(form[key].cost)
    const delayMonths = months(form[key].delay)
    errors[key] = {
      revenue: revenueBp === null ? t('finance.scenarios.errors.percent') : null,
      cost: costBp === null ? t('finance.scenarios.errors.percent') : null,
      delay: delayMonths === null ? t('finance.scenarios.errors.delay') : null,
    }
    if (revenueBp !== null && costBp !== null && delayMonths !== null) {
      scenarios[key] = { revenueBp, costBp, delayMonths }
    }
  }
  if (!scenarios.cautious || !scenarios.optimistic) {
    await nextTick()
    formEl.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  saving.value = true
  formError.value = null
  try {
    await $fetch(`/api/finance/teams/${props.teamId}/plan`, {
      method: 'PUT',
      body: {
        startMonth: props.plan.startMonth,
        months: props.plan.months,
        openingBalanceCents: props.plan.openingBalanceCents,
        scenarios,
      },
    })
    toast.success(t('finance.scenarios.saved'))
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
  <UiDialog v-model:open="open" :title="t('finance.scenarios.editTitle')">
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" ref="formEl" class="ui-form" novalidate @submit.prevent="submit">
      <p class="kern-body">{{ t('finance.scenarios.editIntro') }}</p>
      <fieldset v-for="key in KEYS" :key="key" class="kern-fieldset">
        <legend class="kern-label">{{ t(`finance.scenarios.names.${key}`) }}</legend>
        <div class="kern-fieldset__body ui-stack">
          <UiInput
            v-model="form[key].revenue"
            :label="t('finance.scenarios.fields.revenue')"
            :hint="t('finance.scenarios.fields.revenueHint')"
            :error="errors[key].revenue"
            inputmode="decimal"
            autocomplete="off"
            required
          />
          <UiInput
            v-model="form[key].cost"
            :label="t('finance.scenarios.fields.cost')"
            :hint="t('finance.scenarios.fields.costHint')"
            :error="errors[key].cost"
            inputmode="decimal"
            autocomplete="off"
            required
          />
          <UiInput
            v-model="form[key].delay"
            :label="t('finance.scenarios.fields.delay')"
            :hint="t('finance.scenarios.fields.delayHint')"
            :error="errors[key].delay"
            inputmode="numeric"
            autocomplete="off"
            required
          />
        </div>
      </fieldset>
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">
        {{ t('ui.actions.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
