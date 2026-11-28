<script setup lang="ts">
import type { ArticleListItemDto } from '#layers/knowledge/shared/schemas'

/** Type, visibility and category of an article as text badges (never color only). */
defineProps<{
  article: Pick<ArticleListItemDto, 'type' | 'status' | 'audience' | 'categoryName'>
}>()
</script>

<template>
  <div class="ui-row">
    <UiBadge v-if="article.type !== 'article'" variant="info">
      {{ $t(`knowledge.type.${article.type}`) }}
    </UiBadge>
    <UiBadge v-if="article.status === 'draft'" variant="warning">
      {{ $t('knowledge.status.draft') }}
    </UiBadge>
    <UiBadge v-if="article.audience === 'advisors'" variant="warning">
      {{ $t('knowledge.audience.advisorsBadge') }}
    </UiBadge>
    <UiBadge v-if="article.categoryName" variant="neutral">{{ article.categoryName }}</UiBadge>
  </div>
</template>
