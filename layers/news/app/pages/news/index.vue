<script setup lang="ts">
import type {
  NewsFetchRequestDto,
  NewsItemDto,
  NewsItemPageDto,
  NewsItemStatus,
  NewsSourceDto,
  SharedNewsDto,
} from '#layers/news/shared/schemas'
import { NEWS_ITEM_STATUSES } from '#layers/news/shared/schemas'

definePageMeta({ module: 'news', access: 'news.share.read' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const apiError = useApiError()
const { canAccess, isAdvisoryTeam } = usePermissions()
useHead({ title: () => (isAdvisoryTeam.value ? t('news.title') : t('news.team.title')) })

const canManage = computed(() => canAccess('news.item.manage'))
const canManageSources = computed(() => canAccess('news.source.manage'))

// --- founders: what the advisory team forwarded ------------------------------
const { session } = useSession()
const { data: shared } = await useFetch<SharedNewsDto[]>('/api/news/shared', {
  default: () => [],
  immediate: !isAdvisoryTeam.value,
})
const severalTeams = computed(() => (session.value?.teams.length ?? 0) > 1)

// --- advisory team: the inbox --------------------------------------------------
const isStatus = (value: unknown): value is NewsItemStatus =>
  (NEWS_ITEM_STATUSES as readonly unknown[]).includes(value)
const status = computed<NewsItemStatus>({
  get: () => (isStatus(route.query.status) ? route.query.status : 'new'),
  set: (value) => {
    router.replace({ query: { ...route.query, status: value === 'new' ? undefined : value } })
  },
})
const search = ref('')
const appliedSearch = ref('')
const sourceId = ref('')
const page = ref(1)

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    appliedSearch.value = value.trim()
  }, 300)
})
watch([appliedSearch, sourceId, status], () => {
  page.value = 1
})

const query = computed(() => ({
  status: status.value,
  page: page.value,
  q: appliedSearch.value || undefined,
  sourceId: sourceId.value || undefined,
}))
const { data, refresh } = await useFetch<NewsItemPageDto>('/api/news/items', {
  query,
  default: () => ({
    items: [],
    total: 0,
    page: 1,
    pageSize: 20,
    counts: { new: 0, curated: 0, dismissed: 0 },
  }),
  immediate: isAdvisoryTeam.value,
})
const { data: sources } = await useFetch<NewsSourceDto[]>('/api/news/sources', {
  default: () => [],
  immediate: isAdvisoryTeam.value,
})
const sourceOptions = computed(() =>
  sources.value.map((source) => ({ value: source.id, label: source.name })),
)
const tabs = computed(() =>
  NEWS_ITEM_STATUSES.map((value) => ({
    id: value,
    label: t(`news.tabs.${value}`, { n: data.value.counts[value] }),
  })),
)
const hasFilters = computed(() => Boolean(appliedSearch.value || sourceId.value))
function resetFilters() {
  search.value = ''
  appliedSearch.value = ''
  sourceId.value = ''
}

// --- actions ----------------------------------------------------------------
const busy = ref<{ id: string; action: string } | null>(null)
const busyFor = (item: NewsItemDto) => (busy.value?.id === item.id ? busy.value.action : null)

async function setStatus(item: NewsItemDto, next: NewsItemStatus) {
  busy.value = { id: item.id, action: next }
  try {
    await $fetch(`/api/news/items/${item.id}`, { method: 'PATCH', body: { status: next } })
    toast.success(t(`news.statusChanged.${next}`, { title: item.title }))
    await refresh()
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    busy.value = null
  }
}

async function summarize(item: NewsItemDto) {
  busy.value = { id: item.id, action: 'summarize' }
  try {
    await $fetch(`/api/news/items/${item.id}/summary`, { method: 'POST' })
    toast.success(t('news.summarized', { title: item.title }))
    await refresh()
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    busy.value = null
  }
}

const confirmDelete = ref<NewsItemDto | null>(null)
const confirmOpen = computed({
  get: () => confirmDelete.value !== null,
  set: (value) => {
    if (!value) confirmDelete.value = null
  },
})
async function remove() {
  const item = confirmDelete.value
  if (!item) return
  busy.value = { id: item.id, action: 'remove' }
  try {
    await $fetch(`/api/news/items/${item.id}`, { method: 'DELETE' })
    toast.success(t('news.deleted', { title: item.title }))
    confirmDelete.value = null
    await refresh()
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    busy.value = null
  }
}

const editing = ref<NewsItemDto | null>(null)
const editOpen = ref(false)
function edit(item: NewsItemDto | null) {
  editing.value = item
  editOpen.value = true
}
async function onSaved(item: NewsItemDto) {
  // An item entered by hand is curated: show it there.
  if (!editing.value && status.value !== item.status) status.value = item.status
  await refresh()
}

const sharing = ref<NewsItemDto | null>(null)
const shareOpen = ref(false)
function share(item: NewsItemDto) {
  sharing.value = item
  shareOpen.value = true
}
async function onShared(item: NewsItemDto) {
  sharing.value = item
  await refresh()
}

const fetching = ref(false)
async function fetchNow() {
  fetching.value = true
  try {
    const result = await $fetch<NewsFetchRequestDto>('/api/news/fetch', { method: 'POST' })
    toast.success(result.queued ? t('news.fetch.queued') : t('news.fetch.waiting'))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    fetching.value = false
  }
}
</script>

<template>
  <!-- Founders: what the advisory team selected for them -->
  <template v-if="!isAdvisoryTeam">
    <UiPageHeader :title="t('news.team.title')" :lead="t('news.team.lead')" />
    <UiEmptyState v-if="shared.length === 0" icon="newspaper" :title="t('news.team.empty.title')">
      <p>{{ t('news.team.empty.text') }}</p>
    </UiEmptyState>
    <NewsSharedList v-else :items="shared" :level="2" :show-team="severalTeams" />
  </template>

  <template v-else>
    <UiPageHeader :title="t('news.title')" :lead="t('news.lead')">
      <template #actions>
        <UiButton variant="secondary" icon="link" to="/news/quellen">
          {{ t('news.sources.manage') }}
        </UiButton>
        <UiButton v-if="canManage" variant="secondary" icon="add" @click="edit(null)">
          {{ t('news.actions.add') }}
        </UiButton>
        <UiButton v-if="canManageSources" icon="refresh" :loading="fetching" @click="fetchNow">
          {{ t('news.fetch.now') }}
        </UiButton>
      </template>
    </UiPageHeader>

    <UiAlert
      v-if="sources.length === 0"
      variant="info"
      :title="t('news.noSources.title')"
      class="ui-stack"
    >
      <p class="kern-body">{{ t('news.noSources.text') }}</p>
    </UiAlert>

    <UiTabs v-model="status" :tabs="tabs" :label="t('news.tabs.label')">
      <div class="ui-stack ui-stack--lg">
        <div role="search" class="news-filters" :aria-label="t('news.filters.label')">
          <UiInput v-model="search" type="search" :label="t('news.filters.search')" hide-optional />
          <UiSelect
            v-model="sourceId"
            :label="t('news.filters.source')"
            :options="sourceOptions"
            :placeholder="t('news.filters.allSources')"
            hide-optional
          />
          <UiButton v-if="hasFilters" variant="tertiary" icon="close" @click="resetFilters">
            {{ t('news.filters.reset') }}
          </UiButton>
        </div>

        <p class="kern-body ui-muted" aria-live="polite">
          {{ t(`news.count.${status}`, { n: data.total }, data.total) }}
        </p>

        <UiEmptyState
          v-if="data.items.length === 0"
          icon="newspaper"
          :title="t(`news.empty.${status}.title`)"
          :level="2"
        >
          <p>{{ hasFilters ? t('news.empty.filtered') : t(`news.empty.${status}.text`) }}</p>
        </UiEmptyState>
        <template v-else>
          <h2 class="kern-sr-only">{{ t(`news.tabs.heading.${status}`) }}</h2>
          <ul class="ui-plain-list news-list">
            <NewsItemCard
              v-for="item in data.items"
              :key="item.id"
              :item="item"
              :can-manage="canManage"
              :busy="busyFor(item)"
              @status="setStatus(item, $event)"
              @share="share(item)"
              @edit="edit(item)"
              @summarize="summarize(item)"
              @remove="confirmDelete = item"
            />
          </ul>
          <UiPagination v-model:page="page" :page-size="data.pageSize" :total="data.total" />
        </template>
      </div>
    </UiTabs>

    <NewsItemDialog v-model:open="editOpen" :item="editing" @saved="onSaved" />
    <NewsShareDialog v-model:open="shareOpen" :item="sharing" @saved="onShared" />
    <UiDialog v-model:open="confirmOpen" :title="t('news.confirmDelete.title')">
      <p class="kern-body">{{ t('news.confirmDelete.text', { title: confirmDelete?.title }) }}</p>
      <template #footer>
        <UiButton variant="secondary" @click="confirmDelete = null">
          {{ t('ui.actions.cancel') }}
        </UiButton>
        <UiButton icon="delete" :loading="busy?.action === 'remove'" @click="remove">
          {{ t('news.actions.delete') }}
        </UiButton>
      </template>
    </UiDialog>
  </template>
</template>
