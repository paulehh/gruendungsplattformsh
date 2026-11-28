<script setup lang="ts">
definePageMeta({ module: 'backup', access: 'backup.run.read' })

const { t } = useI18n()
useHead({ title: () => t('backup.title') })

const FEATURE_COUNT = 5
const features = computed(() =>
  Array.from({ length: FEATURE_COUNT }, (_, index) => t(`backup.features.${index + 1}`)),
)
</script>

<template>
  <UiPlannedModule
    icon="cloud-sync"
    :title="t('backup.title')"
    :description="t('backup.description')"
    :session="7"
    :features="features"
  />
</template>
