<script setup lang="ts">
import type { IconName } from '../utils/icons'
import { icons } from '../utils/icons'

const props = withDefaults(
  defineProps<{
    name: IconName | (string & {})
    size?: 'sm' | 'md' | 'lg' | 'xl'
    /** Accessible name. Without it the icon is decorative and hidden. */
    label?: string
  }>(),
  { size: 'md', label: undefined },
)

const svg = computed(() => icons[props.name as IconName] ?? icons.help)
</script>

<template>
  <!-- eslint-disable vue/no-v-html -- static, bundled SVG from the icon registry -->
  <span
    class="ui-icon"
    :class="`ui-icon--${size}`"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
    v-html="svg"
  />
</template>
