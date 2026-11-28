<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

defineProps<{
  title: string
  lead?: string
  /** Optional "back" link above the title. */
  backTo?: RouteLocationRaw
  backLabel?: string
}>()
</script>

<template>
  <header class="ui-page-header">
    <NuxtLink
      v-if="backTo"
      :to="backTo"
      class="kern-link kern-link--no-visited-state ui-page-header__back"
    >
      <UiIcon name="arrow-back" size="sm" />
      {{ backLabel }}
    </NuxtLink>
    <div class="ui-page-header__row">
      <div>
        <h1 class="kern-heading-large">{{ title }}</h1>
        <p v-if="lead" class="kern-body kern-body--muted ui-page-header__lead">{{ lead }}</p>
      </div>
      <div v-if="$slots.actions" class="ui-page-header__actions"><slot name="actions" /></div>
    </div>
  </header>
</template>
