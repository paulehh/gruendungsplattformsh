<script setup lang="ts">
definePageMeta({ module: 'canvas', access: 'canvas.board.read' })

const { t } = useI18n()
useHead({ title: () => t('canvas.title') })

const FEATURE_COUNT = 5
const features = computed(() =>
  Array.from({ length: FEATURE_COUNT }, (_, index) => t(`canvas.features.${index + 1}`)),
)
</script>

<template>
  <UiPlannedModule
    icon="view-quilt"
    :title="t('canvas.title')"
    :description="t('canvas.description')"
    :session="2"
    :features="features"
  />
</template>
