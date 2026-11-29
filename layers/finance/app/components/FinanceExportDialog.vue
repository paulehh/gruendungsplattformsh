<script setup lang="ts">
import { SCENARIO_KEYS } from '#layers/finance/shared/plan'
import { EXPORT_FORMATS } from '#layers/finance/shared/schemas'

/** Choose format (and for CSV the scenario), then download the file (G4). */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const format = ref<string>('xlsx')
const scenario = ref<string>('base')

watch(open, (isOpen) => {
  if (isOpen) {
    format.value = 'xlsx'
    scenario.value = 'base'
  }
})

const formatOptions = computed(() =>
  EXPORT_FORMATS.map((value) => ({
    value,
    label: t(`finance.export.${value}`),
  })),
)
const scenarioOptions = computed(() =>
  SCENARIO_KEYS.map((value) => ({ value, label: t(`finance.scenarios.names.${value}`) })),
)
const href = computed(() => {
  const query = new URLSearchParams({ format: format.value })
  if (format.value === 'csv') query.set('scenario', scenario.value)
  return `/api/finance/teams/${props.teamId}/export?${query}`
})
</script>

<template>
  <UiDialog v-model:open="open" :title="t('finance.export.label')">
    <div class="ui-form">
      <p class="kern-body">{{ t('finance.export.hint') }}</p>
      <UiSelect
        v-model="format"
        :label="t('finance.export.format')"
        :options="formatOptions"
        required
      />
      <UiSelect
        v-if="format === 'csv'"
        v-model="scenario"
        :label="t('finance.export.scenario')"
        :options="scenarioOptions"
        required
      />
    </div>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <a class="kern-btn kern-btn--primary" :href="href" download @click="open = false">
        <UiIcon name="download" />
        <span class="kern-label">{{ t('finance.export.download') }}</span>
      </a>
    </template>
  </UiDialog>
</template>
