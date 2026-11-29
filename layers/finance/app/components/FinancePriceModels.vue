<script setup lang="ts">
import { calculatePrice } from '#layers/finance/shared/pricing'
import type { FinancePriceModelDto } from '#layers/finance/shared/schemas'
import { FINANCE_MAX_PRICE_MODELS } from '#layers/finance/shared/schemas'

/** Tab "Preise": the team's price calculations (G1). */
const props = defineProps<{
  teamId: string
  teamName: string
  models: FinancePriceModelDto[]
  canManage: boolean
}>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const fmt = useFinanceFormat()

const dialogOpen = ref(false)
const editing = ref<FinancePriceModelDto | null>(null)

const cards = computed(() =>
  props.models.map((model) => ({ model, calculation: calculatePrice(model) })),
)

function create() {
  editing.value = null
  dialogOpen.value = true
}
function edit(model: FinancePriceModelDto) {
  editing.value = model
  dialogOpen.value = true
}

async function remove(model: FinancePriceModelDto) {
  if (!window.confirm(t('finance.prices.deleteConfirm', { name: model.name }))) return
  try {
    await $fetch(`/api/finance/prices/${model.id}`, { method: 'DELETE' })
    toast.success(t('finance.prices.deleted', { name: model.name }))
    emit('changed')
  } catch (error) {
    toast.error(apiError(error))
  }
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div class="ui-row ui-row--between">
      <p class="kern-body">{{ t('finance.prices.intro') }}</p>
      <UiButton
        v-if="canManage && models.length"
        icon="add"
        :disabled="models.length >= FINANCE_MAX_PRICE_MODELS"
        @click="create"
      >
        {{ t('finance.prices.create') }}
      </UiButton>
    </div>

    <UiEmptyState
      v-if="models.length === 0"
      icon="payments"
      :title="t('finance.prices.empty.title')"
      :level="2"
    >
      <p>{{ canManage ? t('finance.prices.empty.text') : t('finance.prices.empty.readOnly') }}</p>
      <UiButton v-if="canManage" icon="add" @click="create">
        {{ t('finance.prices.create') }}
      </UiButton>
    </UiEmptyState>

    <div v-else class="fin-cards">
      <UiCard
        v-for="{ model, calculation } in cards"
        :key="model.id"
        as="article"
        :level="2"
        :title="model.name"
        :subline="model.unit ? t('finance.prices.perUnit', { unit: model.unit }) : undefined"
      >
        <div class="ui-stack">
          <p class="kern-body kern-body--small ui-muted">
            {{
              t(`finance.prices.methodSummary.${model.method}`, { rate: fmt.percent(model.rateBp) })
            }}
          </p>
          <FinancePriceFigures :calculation="calculation" :vat-bp="model.vatBp" />

          <div v-if="model.costItems.length" class="ui-table-wrap">
            <table class="kern-table kern-table--small">
              <caption class="kern-sr-only">
                {{
                  t('finance.prices.costsCaption', { name: model.name })
                }}
              </caption>
              <thead class="kern-table__head">
                <tr class="kern-table__row">
                  <th scope="col" class="kern-table__header">
                    {{ t('finance.prices.fields.costLabel') }}
                  </th>
                  <th scope="col" class="kern-table__header kern-table__header--numeric">
                    {{ t('finance.prices.costPerUnit') }}
                  </th>
                </tr>
              </thead>
              <tbody class="kern-table__body">
                <tr v-for="(item, index) in model.costItems" :key="index" class="kern-table__row">
                  <th scope="row" class="kern-table__cell">{{ item.label }}</th>
                  <td class="kern-table__cell kern-table__cell--numeric">
                    {{ fmt.cents(item.amountCents) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div v-if="model.fixedCostsCents !== null">
            <p class="kern-body kern-body--small">
              {{ t('finance.prices.fixedCosts', { amount: fmt.cents(model.fixedCostsCents) }) }}
            </p>
          </div>

          <div v-if="model.assumptions.length">
            <h3 class="kern-label">{{ t('finance.prices.assumptions') }}</h3>
            <ul class="fin-assumptions">
              <li v-for="(assumption, index) in model.assumptions" :key="index">
                {{ assumption }}
              </li>
            </ul>
          </div>
          <p v-else class="kern-body kern-body--small ui-muted">
            {{ t('finance.prices.noAssumptions') }}
          </p>

          <p v-if="model.usedBy" class="kern-body kern-body--small ui-muted">
            {{ t('finance.prices.usedBy', { count: model.usedBy }, model.usedBy) }}
          </p>

          <div v-if="canManage" class="ui-row">
            <UiButton
              variant="secondary"
              icon="edit"
              :aria-label="t('finance.prices.editLabel', { name: model.name })"
              @click="edit(model)"
            >
              {{ t('ui.actions.edit') }}
            </UiButton>
            <UiButton
              variant="tertiary"
              icon="delete"
              :aria-label="t('finance.prices.deleteLabel', { name: model.name })"
              @click="remove(model)"
            >
              {{ t('ui.actions.delete') }}
            </UiButton>
          </div>
        </div>
      </UiCard>
    </div>

    <FinancePriceModelDialog
      v-if="canManage"
      v-model:open="dialogOpen"
      :team-id="teamId"
      :model="editing"
      @saved="emit('changed')"
    />
  </div>
</template>
