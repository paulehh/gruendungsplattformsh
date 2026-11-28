<script setup lang="ts">
definePageMeta({ module: 'leads', access: 'leads.contact.read' })

const { t } = useI18n()
useHead({ title: () => t('leads.title') })

const FEATURE_COUNT = 5
const features = computed(() =>
  Array.from({ length: FEATURE_COUNT }, (_, index) => t(`leads.features.${index + 1}`)),
)
</script>

<template>
  <UiPlannedModule
    icon="contacts"
    :title="t('leads.title')"
    :description="t('leads.description')"
    :session="5"
    :features="features"
  />
</template>
