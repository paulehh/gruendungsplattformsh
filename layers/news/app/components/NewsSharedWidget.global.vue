<script setup lang="ts">
import type { SharedNewsDto } from '#layers/news/shared/schemas'

/** Start page card for founders: the latest funding hints for their team. */
const { t } = useI18n()
const format = useFormat()
const { data: items } = await useFetch<SharedNewsDto[]>('/api/news/shared', {
  query: { limit: 3 },
  default: () => [],
})
</script>

<template>
  <UiCard :title="t('news.widget.title')">
    <ul v-if="items.length" class="ui-plain-list ui-stack ui-stack--sm">
      <li v-for="item in items" :key="item.id">
        <a :href="item.url" class="kern-link" target="_blank" rel="noopener noreferrer">
          {{ item.title }}
          <span class="kern-sr-only">{{ t('news.newTab') }}</span>
        </a>
        <div v-if="item.deadline" class="kern-body--small">
          {{ t('news.deadline', { date: format.day(item.deadline) }) }}
        </div>
      </li>
    </ul>
    <p v-else class="kern-body ui-muted">{{ t('news.widget.empty') }}</p>
    <template #footer>
      <NuxtLink to="/news" class="kern-link">{{ t('news.widget.all') }}</NuxtLink>
    </template>
  </UiCard>
</template>
