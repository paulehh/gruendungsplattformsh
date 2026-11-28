<script setup lang="ts">
import type { IconName } from '../utils/icons'

/**
 * Placeholder page for modules that are designed but not built yet: says what
 * is coming, when, and what the user can do in the meantime.
 */
defineProps<{
  icon: IconName
  title: string
  description: string
  session?: number
  features: string[]
}>()
</script>

<template>
  <div>
    <UiPageHeader :title="title" :lead="description" />
    <div class="ui-planned">
      <UiEmptyState :icon="icon" :title="$t('ui.planned.title')">
        <p v-if="session">{{ $t('ui.planned.session', { session }) }}</p>
        <p v-else>{{ $t('ui.planned.later') }}</p>
        <template v-if="$slots.default" #actions><slot /></template>
      </UiEmptyState>
      <UiCard :title="$t('ui.planned.features')" :level="2">
        <ul class="kern-list kern-list--bullet">
          <li v-for="feature in features" :key="feature" class="kern-body">{{ feature }}</li>
        </ul>
      </UiCard>
    </div>
  </div>
</template>
