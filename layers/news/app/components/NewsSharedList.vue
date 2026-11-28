<script setup lang="ts">
import type { SharedNewsDto } from '#layers/news/shared/schemas'

/**
 * Funding hints forwarded to a team: title with link, summary, deadline and
 * the note of the advisory team. Used on the founders' page, the team tab
 * and the start page.
 */
const props = withDefaults(
  defineProps<{
    items: SharedNewsDto[]
    /** Heading level of the item titles (document outline). */
    level?: 2 | 3 | 4
    showTeam?: boolean
    /** Offer „Zurücknehmen“ (advisory team). */
    removable?: boolean
    removing?: string | null
  }>(),
  { level: 3, removing: null },
)
const emit = defineEmits<{ remove: [item: SharedNewsDto] }>()

const { t } = useI18n()
const format = useFormat()
const heading = computed(() => `h${props.level}`)
</script>

<template>
  <ul class="ui-plain-list news-team-list">
    <li v-for="item in items" :key="item.id" class="news-item">
      <component :is="heading" class="kern-title kern-title--small news-item__title">
        <a :href="item.url" class="kern-link" target="_blank" rel="noopener noreferrer">
          {{ item.title }}
          <UiIcon name="open-in-new" size="sm" />
          <span class="kern-sr-only">{{ t('news.newTab') }}</span>
        </a>
      </component>
      <p class="news-item__meta kern-body--small">
        <UiBadge v-if="item.deadline" variant="warning">
          {{ t('news.deadline', { date: format.day(item.deadline) }) }}
        </UiBadge>
        <span v-if="showTeam">{{ item.teamName }}</span>
        <span class="ui-muted">
          {{
            item.sharedByName
              ? t('news.shared.byOn', { name: item.sharedByName, date: format.date(item.sharedAt) })
              : t('news.shared.on', { date: format.date(item.sharedAt) })
          }}
        </span>
      </p>
      <p v-if="item.note" class="kern-body">
        <span class="news-item__label">{{ t('news.shared.note') }}</span> {{ item.note }}
      </p>
      <p v-if="item.summary" class="kern-body">{{ item.summary }}</p>
      <div v-if="removable" class="ui-row news-item__actions">
        <UiButton
          size="small"
          variant="tertiary"
          icon="remove"
          :loading="removing === item.id"
          :aria-label="`${t('news.shared.remove')}: ${item.title}`"
          @click="emit('remove', item)"
        >
          {{ t('news.shared.remove') }}
        </UiButton>
      </div>
    </li>
  </ul>
</template>
