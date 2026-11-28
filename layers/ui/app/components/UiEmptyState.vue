<script setup lang="ts">
import type { IconName } from '../utils/icons'

/** Explains what belongs here and what to do next – never a dead end. */
withDefaults(
  defineProps<{
    icon?: IconName
    title: string
    level?: 2 | 3 | 4
  }>(),
  { icon: 'lightbulb', level: 2 },
)
</script>

<template>
  <div class="ui-empty">
    <UiIcon :name="icon" size="xl" class="ui-empty__icon" />
    <component :is="`h${level}`" class="kern-heading-small">{{ title }}</component>
    <div v-if="$slots.default" class="kern-body ui-empty__text"><slot /></div>
    <div v-if="$slots.actions" class="ui-empty__actions"><slot name="actions" /></div>
  </div>
</template>
