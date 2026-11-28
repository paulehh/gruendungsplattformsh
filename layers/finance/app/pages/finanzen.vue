<script setup lang="ts">
definePageMeta({ module: 'finance', access: 'finance.plan.read' })

const { t } = useI18n()
useHead({ title: () => t('finance.title') })

const FEATURE_COUNT = 5
const features = computed(() =>
  Array.from({ length: FEATURE_COUNT }, (_, index) => t(`finance.features.${index + 1}`)),
)
</script>

<template>
  <UiPlannedModule
    icon="payments"
    :title="t('finance.title')"
    :description="t('finance.description')"
    :session="6"
    :features="features"
  />
</template>
