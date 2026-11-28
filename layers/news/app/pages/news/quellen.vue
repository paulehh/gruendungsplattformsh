<script setup lang="ts">
import type { NewsSourceDto } from '#layers/news/shared/schemas'

definePageMeta({ module: 'news', access: 'news.item.read' })

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { canAccess } = usePermissions()
useHead({ title: () => t('news.sources.title') })

const canManage = computed(() => canAccess('news.source.manage'))
const { data: sources, refresh } = await useFetch<NewsSourceDto[]>('/api/news/sources', {
  default: () => [],
})

const editing = ref<NewsSourceDto | null>(null)
const dialogOpen = ref(false)
function open(source: NewsSourceDto | null) {
  editing.value = source
  dialogOpen.value = true
}

const deleting = ref<NewsSourceDto | null>(null)
const removing = ref(false)
const confirmOpen = computed({
  get: () => deleting.value !== null,
  set: (value) => {
    if (!value) deleting.value = null
  },
})
async function remove() {
  const source = deleting.value
  if (!source) return
  removing.value = true
  try {
    await $fetch(`/api/news/sources/${source.id}`, { method: 'DELETE' })
    toast.success(t('news.sources.deleted', { name: source.name }))
    deleting.value = null
    await refresh()
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    removing.value = false
  }
}

/** Last fetch: „ok“ or the translated error code. */
function lastStatus(source: NewsSourceDto): { label: string; variant: 'success' | 'danger' } {
  if (source.lastStatus === 'ok') return { label: t('news.sources.statusOk'), variant: 'success' }
  return { label: apiError({ data: { data: { code: source.lastStatus } } }), variant: 'danger' }
}
</script>

<template>
  <UiPageHeader
    :title="t('news.sources.title')"
    :lead="t('news.sources.lead')"
    back-to="/news"
    :back-label="t('news.sources.back')"
  >
    <template v-if="canManage" #actions>
      <UiButton icon="add" @click="open(null)">{{ t('news.sources.add') }}</UiButton>
    </template>
  </UiPageHeader>

  <UiAlert variant="info" :title="t('news.sources.privacy.title')">
    <p class="kern-body">{{ t('news.sources.privacy.text') }}</p>
  </UiAlert>

  <UiEmptyState v-if="sources.length === 0" icon="link" :title="t('news.sources.empty.title')">
    <p>{{ canManage ? t('news.sources.empty.text') : t('news.sources.empty.readOnly') }}</p>
  </UiEmptyState>
  <div v-else class="ui-table-wrap">
    <table class="kern-table">
      <caption class="kern-sr-only">
        {{
          t('news.sources.caption')
        }}
      </caption>
      <thead class="kern-table__head">
        <tr class="kern-table__row">
          <th scope="col" class="kern-table__header">{{ t('news.sources.name') }}</th>
          <th scope="col" class="kern-table__header">{{ t('news.sources.kind') }}</th>
          <th scope="col" class="kern-table__header">{{ t('news.sources.state') }}</th>
          <th scope="col" class="kern-table__header">{{ t('news.sources.lastFetch') }}</th>
          <th scope="col" class="kern-table__header kern-table__header--numeric">
            {{ t('news.sources.items') }}
          </th>
          <th v-if="canManage" scope="col" class="kern-table__header">
            {{ t('news.sources.actions') }}
          </th>
        </tr>
      </thead>
      <tbody class="kern-table__body">
        <tr v-for="source in sources" :key="source.id" class="kern-table__row">
          <th scope="row" class="kern-table__cell">
            {{ source.name }}
            <div class="kern-body--small ui-muted news-url">{{ source.url }}</div>
            <div v-if="source.linkFilter" class="kern-body--small ui-muted">
              {{ t('news.sources.filterShort', { filter: source.linkFilter }) }}
            </div>
          </th>
          <td class="kern-table__cell">{{ t(`news.sources.kinds.${source.kind}`) }}</td>
          <td class="kern-table__cell">
            <UiBadge :variant="source.active ? 'success' : 'neutral'">
              {{ source.active ? t('news.sources.isActive') : t('news.sources.isPaused') }}
            </UiBadge>
          </td>
          <td class="kern-table__cell">
            <template v-if="source.lastFetchedAt">
              <span class="ui-nowrap">{{ format.dateTime(source.lastFetchedAt) }}</span>
              <div>
                <UiBadge :variant="lastStatus(source).variant">{{
                  lastStatus(source).label
                }}</UiBadge>
              </div>
            </template>
            <span v-else class="ui-muted">{{ t('news.sources.never') }}</span>
          </td>
          <td class="kern-table__cell kern-table__cell--numeric">{{ source.itemCount }}</td>
          <td v-if="canManage" class="kern-table__cell">
            <div class="ui-row">
              <UiButton
                size="small"
                variant="tertiary"
                icon="edit"
                :aria-label="`${t('news.sources.edit')}: ${source.name}`"
                @click="open(source)"
              >
                {{ t('news.sources.edit') }}
              </UiButton>
              <UiButton
                size="small"
                variant="tertiary"
                icon="delete"
                :aria-label="`${t('news.sources.delete')}: ${source.name}`"
                @click="deleting = source"
              >
                {{ t('news.sources.delete') }}
              </UiButton>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <NewsSourceDialog v-model:open="dialogOpen" :source="editing" @saved="refresh" />
  <UiDialog v-model:open="confirmOpen" :title="t('news.sources.confirmDelete.title')">
    <p class="kern-body">
      {{ t('news.sources.confirmDelete.text', { name: deleting?.name }) }}
    </p>
    <template #footer>
      <UiButton variant="secondary" @click="deleting = null">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton icon="delete" :loading="removing" @click="remove">
        {{ t('news.sources.delete') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
