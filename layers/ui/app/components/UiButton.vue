<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { IconName } from '../utils/icons'

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'tertiary'
    size?: 'default' | 'small' | 'x-small'
    type?: 'button' | 'submit'
    icon?: IconName
    iconRight?: IconName
    /** Renders a link that looks like a button. */
    to?: RouteLocationRaw
    disabled?: boolean
    loading?: boolean
    block?: boolean
    /** Hide the text visually (icon-only button); the label stays accessible. */
    iconOnly?: boolean
  }>(),
  {
    variant: 'primary',
    size: 'default',
    type: 'button',
    icon: undefined,
    iconRight: undefined,
    to: undefined,
  },
)

const classes = computed(() => [
  'kern-btn',
  `kern-btn--${props.variant}`,
  props.size !== 'default' && `kern-btn--${props.size}`,
  props.block && 'kern-btn--block',
  props.iconOnly && 'ui-btn--icon-only',
])
</script>

<template>
  <NuxtLink v-if="to && !disabled" :to="to" :class="classes">
    <UiIcon v-if="icon" :name="icon" />
    <span class="kern-label" :class="{ 'kern-sr-only': iconOnly }"><slot /></span>
    <UiIcon v-if="iconRight" :name="iconRight" />
  </NuxtLink>
  <button
    v-else
    :type="type"
    :class="classes"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
  >
    <UiIcon v-if="icon" :name="loading ? 'hourglass-empty' : icon" />
    <span class="kern-label" :class="{ 'kern-sr-only': iconOnly }"><slot /></span>
    <UiIcon v-if="iconRight" :name="iconRight" />
  </button>
</template>
