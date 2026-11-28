<script setup lang="ts">
import { splitHighlight } from '#layers/knowledge/shared/text'

/**
 * Renders an excerpt whose search hits are wrapped in marker characters.
 * The text is split into segments and output as text nodes – never as HTML.
 */
const props = defineProps<{ text: string }>()
const segments = computed(() => splitHighlight(props.text))
</script>

<template>
  <span>
    <template v-for="(segment, index) in segments" :key="index">
      <mark v-if="segment.highlighted" class="kb-highlight">{{ segment.text }}</mark>
      <template v-else>{{ segment.text }}</template>
    </template>
  </span>
</template>
