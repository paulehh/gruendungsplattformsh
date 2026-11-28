<script setup lang="ts">
import type { ArticleLinkDto } from '#layers/knowledge/shared/schemas'

/** Badges like "Kunde · Stufe 1–3" for the readiness levels an article helps with. */
defineProps<{ links: ArticleLinkDto[] }>()
const { dimensionName } = useKnowledgeDimensions()
</script>

<template>
  <ul v-if="links.length" class="ui-plain-list ui-row" :aria-label="$t('knowledge.links.title')">
    <li v-for="link in links" :key="`${link.dimensionKey}-${link.levelMin}-${link.levelMax}`">
      <UiBadge variant="info">
        {{
          link.levelMin === link.levelMax
            ? $t('knowledge.links.badgeSingle', {
                dimension: dimensionName(link.dimensionKey),
                min: link.levelMin,
              })
            : $t('knowledge.links.badge', {
                dimension: dimensionName(link.dimensionKey),
                min: link.levelMin,
                max: link.levelMax,
              })
        }}
      </UiBadge>
    </li>
  </ul>
</template>
