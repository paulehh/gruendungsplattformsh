<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const { t } = useI18n()
useTheme()
useHead({ htmlAttrs: { lang: useLanguage().tag } })

const kind = computed(() =>
  props.error.statusCode === 403
    ? 'forbidden'
    : props.error.statusCode === 404
      ? 'notFound'
      : 'generic',
)
useHead({ title: () => t(`ui.error.${kind.value}.title`) })
</script>

<template>
  <div class="gp-auth">
    <main class="gp-auth__panel">
      <UiEmptyState icon="error" :title="t(`ui.error.${kind}.title`)" :level="2">
        <p>{{ t(`ui.error.${kind}.text`) }}</p>
        <template #actions>
          <UiButton icon="home" @click="clearError({ redirect: '/' })">{{
            t('ui.error.home')
          }}</UiButton>
        </template>
      </UiEmptyState>
    </main>
  </div>
</template>
