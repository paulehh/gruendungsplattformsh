<script setup lang="ts">
definePageMeta({ module: 'news', access: 'news.item.read' })

const { t } = useI18n()
useHead({ title: () => t('news.title') })

const FEATURE_COUNT = 5
const features = computed(() =>
  Array.from({ length: FEATURE_COUNT }, (_, index) => t(`news.features.${index + 1}`)),
)
</script>

<template>
  <UiPlannedModule
    icon="newspaper"
    :title="t('news.title')"
    :description="t('news.description')"
    :session="4"
    :features="features"
  />
</template>
