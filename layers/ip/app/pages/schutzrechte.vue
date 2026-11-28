<script setup lang="ts">
definePageMeta({ module: 'ip', access: 'ip.right.read' })

const { t } = useI18n()
useHead({ title: () => t('ip.title') })

const FEATURE_COUNT = 5
const features = computed(() =>
  Array.from({ length: FEATURE_COUNT }, (_, index) => t(`ip.features.${index + 1}`)),
)
</script>

<template>
  <UiPlannedModule
    icon="gavel"
    :title="t('ip.title')"
    :description="t('ip.description')"
    :session="3"
    :features="features"
  />
</template>
