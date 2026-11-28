<script setup lang="ts">
definePageMeta({ module: 'transfer', access: 'transfer.export.run' })

const { t } = useI18n()
useHead({ title: () => t('transfer.title') })

const FEATURE_COUNT = 5
const features = computed(() =>
  Array.from({ length: FEATURE_COUNT }, (_, index) => t(`transfer.features.${index + 1}`)),
)
</script>

<template>
  <UiPlannedModule
    icon="swap-vert"
    :title="t('transfer.title')"
    :description="t('transfer.description')"
    :session="7"
    :features="features"
  />
</template>
