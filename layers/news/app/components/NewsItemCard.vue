<script setup lang="ts">
import type { NewsItemDto, NewsItemStatus } from '#layers/news/shared/schemas'

/** One item in the inbox of the advisory team, with the curation actions. */
const props = defineProps<{
  item: NewsItemDto
  canManage: boolean
  /** Action currently running for this item (button shows a spinner). */
  busy?: string | null
}>()
const emit = defineEmits<{
  status: [status: NewsItemStatus]
  share: []
  edit: []
  summarize: []
  remove: []
}>()

const { t } = useI18n()
const format = useFormat()
const titleId = useId()

const sharedWith = computed(() => props.item.shares.map((share) => share.teamName).join(', '))
/** Accessible name of a small button: visible text first, then the item (SC 2.5.3). */
const named = (text: string) => `${text}: ${props.item.title}`
</script>

<template>
  <li class="news-item">
    <article class="ui-stack ui-stack--sm" :aria-labelledby="titleId">
      <h3 :id="titleId" class="kern-title kern-title--small news-item__title">
        <a :href="item.url" class="kern-link" target="_blank" rel="noopener noreferrer">
          {{ item.title }}
          <UiIcon name="open-in-new" size="sm" />
          <span class="kern-sr-only">{{ t('news.newTab') }}</span>
        </a>
      </h3>
      <p class="news-item__meta kern-body--small">
        <span>{{ item.sourceName ?? t('news.item.manual') }}</span>
        <span v-if="item.publishedAt" class="ui-muted">
          {{ t('news.item.published', { date: format.date(item.publishedAt) }) }}
        </span>
        <UiBadge v-if="item.deadline" variant="warning">
          {{ t('news.deadline', { date: format.day(item.deadline) }) }}
        </UiBadge>
      </p>
      <p v-if="item.summary" class="kern-body">
        <span class="news-item__label">{{ t('news.item.summary') }}</span> {{ item.summary }}
      </p>
      <p v-else-if="item.excerpt" class="kern-body">
        <span class="news-item__label">{{ t('news.item.excerpt') }}</span> {{ item.excerpt }}
      </p>
      <p v-else class="kern-body ui-muted">{{ t('news.item.noText') }}</p>
      <p v-if="item.shares.length" class="kern-body kern-body--small">
        <span class="news-item__label">{{ t('news.item.sharedWith') }}</span> {{ sharedWith }}
      </p>

      <div v-if="canManage" class="ui-row news-item__actions">
        <UiButton
          v-if="item.status === 'new'"
          size="small"
          icon="check"
          :loading="busy === 'curated'"
          :aria-label="named(t('news.actions.curate'))"
          @click="emit('status', 'curated')"
        >
          {{ t('news.actions.curate') }}
        </UiButton>
        <UiButton
          v-if="item.status !== 'dismissed'"
          size="small"
          variant="secondary"
          icon="send"
          :aria-label="named(t('news.actions.share'))"
          @click="emit('share')"
        >
          {{ t('news.actions.share') }}
        </UiButton>
        <UiButton
          v-if="!item.summary && item.status !== 'dismissed'"
          size="small"
          variant="secondary"
          icon="auto-awesome"
          :loading="busy === 'summarize'"
          :aria-label="named(t('news.actions.summarize'))"
          @click="emit('summarize')"
        >
          {{ t('news.actions.summarize') }}
        </UiButton>
        <UiButton
          size="small"
          variant="tertiary"
          icon="edit"
          :aria-label="named(t('news.actions.edit'))"
          @click="emit('edit')"
        >
          {{ t('news.actions.edit') }}
        </UiButton>
        <UiButton
          v-if="item.status !== 'dismissed'"
          size="small"
          variant="tertiary"
          icon="block"
          :loading="busy === 'dismissed'"
          :aria-label="named(t('news.actions.dismiss'))"
          @click="emit('status', 'dismissed')"
        >
          {{ t('news.actions.dismiss') }}
        </UiButton>
        <template v-else>
          <UiButton
            size="small"
            variant="secondary"
            icon="history"
            :loading="busy === 'new'"
            :aria-label="named(t('news.actions.restore'))"
            @click="emit('status', 'new')"
          >
            {{ t('news.actions.restore') }}
          </UiButton>
          <UiButton
            size="small"
            variant="tertiary"
            icon="delete"
            :loading="busy === 'remove'"
            :aria-label="named(t('news.actions.delete'))"
            @click="emit('remove')"
          >
            {{ t('news.actions.delete') }}
          </UiButton>
        </template>
      </div>
    </article>
  </li>
</template>
