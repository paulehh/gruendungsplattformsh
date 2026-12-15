<script setup lang="ts">
import type { LocationQueryValue } from 'vue-router'
import type { ArticleListDto, CategoryListDto } from '#layers/knowledge/shared/schemas'
import {
  ARTICLE_STATUSES,
  ARTICLE_TYPES,
  DEFAULT_PAGE_SIZE,
} from '#layers/knowledge/shared/schemas'

definePageMeta({ module: 'knowledge', access: 'knowledge.article.read' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { canAccess, isAdvisoryTeam } = usePermissions()
useHead({ title: () => t('knowledge.title') })

const canManage = computed(() => canAccess('knowledge.article.manage'))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const first = (value: LocationQueryValue | LocationQueryValue[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? ''
const oneOf = <T extends string>(value: string, allowed: readonly T[]) =>
  (allowed as readonly string[]).includes(value) ? (value as T) : undefined

// The URL is the source of truth for search and filters (shareable, back button works).
const filters = computed(() => ({
  q: first(route.query.q).trim().slice(0, 200) || undefined,
  categoryId: UUID.test(first(route.query.kategorie)) ? first(route.query.kategorie) : undefined,
  type: oneOf(first(route.query.art), ARTICLE_TYPES),
  status: canManage.value ? oneOf(first(route.query.status), ARTICLE_STATUSES) : undefined,
  tag: first(route.query.schlagwort).trim().slice(0, 40) || undefined,
  page: Math.max(1, Number.parseInt(first(route.query.seite), 10) || 1),
}))
const hasFilters = computed(() => {
  const { q, categoryId, type, status, tag } = filters.value
  return Boolean(q || categoryId || type || status || tag)
})

const { data, status: loadState } = await useFetch<ArticleListDto>('/api/knowledge/articles', {
  query: computed(() => ({ ...filters.value, pageSize: DEFAULT_PAGE_SIZE })),
})
const { data: categoryData } = await useFetch<CategoryListDto>('/api/knowledge/categories')

const form = reactive({ q: '', categoryId: '', type: '', status: '' })
watch(
  filters,
  (value) => {
    form.q = value.q ?? ''
    form.categoryId = value.categoryId ?? ''
    form.type = value.type ?? ''
    form.status = value.status ?? ''
  },
  { immediate: true },
)

function navigate(next: { tag?: string; page?: number }) {
  return router.push({
    query: {
      q: form.q.trim() || undefined,
      kategorie: form.categoryId || undefined,
      art: form.type || undefined,
      status: form.status || undefined,
      schlagwort: next.tag || undefined,
      seite: next.page && next.page > 1 ? String(next.page) : undefined,
    },
  })
}
const submit = () => navigate({ tag: filters.value.tag })
const reset = () => router.push({ query: {} })
const page = computed({
  get: () => filters.value.page,
  set: (value) => void navigate({ tag: filters.value.tag, page: value }),
})

const categoryOptions = computed(() =>
  (categoryData.value?.categories ?? []).map((category) => ({
    value: category.id,
    label: `${category.name} (${category.articleCount})`,
  })),
)
// Cheat sheet entries (D9) are never shown to founders.
const typeOptions = computed(() =>
  ARTICLE_TYPES.filter((value) => value !== 'faq' || canManage.value).map((value) => ({
    value,
    label: t(`knowledge.type.${value}`),
  })),
)
const statusOptions = ARTICLE_STATUSES.map((value) => ({
  value,
  label: t(`knowledge.status.${value}`),
}))
const total = computed(() => data.value?.total ?? 0)
</script>

<template>
  <UiPageHeader
    :title="t('knowledge.title')"
    :lead="isAdvisoryTeam ? t('knowledge.leadAdvisory') : t('knowledge.leadFounder')"
  >
    <template v-if="canManage" #actions>
      <UiButton to="/wissen/neu" icon="add">{{ t('knowledge.actions.create') }}</UiButton>
      <UiButton
        v-if="canAccess('knowledge.import.run')"
        variant="secondary"
        to="/wissen/import"
        icon="upload"
      >
        {{ t('knowledge.actions.import') }}
      </UiButton>
      <UiButton
        v-if="canAccess('knowledge.category.manage')"
        variant="secondary"
        to="/wissen/kategorien"
        icon="tune"
      >
        {{ t('knowledge.actions.categories') }}
      </UiButton>
    </template>
  </UiPageHeader>

  <form
    class="kb-search"
    role="search"
    :aria-label="t('knowledge.search.formLabel')"
    @submit.prevent="submit"
  >
    <UiInput
      v-model="form.q"
      class="kb-search__query"
      type="search"
      :label="t('knowledge.search.label')"
      :placeholder="t('knowledge.search.placeholder')"
      :maxlength="200"
      hide-optional
    />
    <UiSelect
      v-model="form.categoryId"
      :label="t('knowledge.search.category')"
      :options="categoryOptions"
      :placeholder="t('knowledge.search.allCategories')"
      hide-optional
    />
    <UiSelect
      v-model="form.type"
      :label="t('knowledge.search.type')"
      :options="typeOptions"
      :placeholder="t('knowledge.search.allTypes')"
      hide-optional
    />
    <UiSelect
      v-if="canManage"
      v-model="form.status"
      :label="t('knowledge.search.status')"
      :options="statusOptions"
      :placeholder="t('knowledge.search.allStatuses')"
      hide-optional
    />
    <div class="kb-search__actions">
      <UiButton type="submit" icon="search">{{ t('knowledge.search.submit') }}</UiButton>
      <UiButton v-if="hasFilters" variant="tertiary" icon="refresh" @click="reset">
        {{ t('knowledge.search.reset') }}
      </UiButton>
    </div>
  </form>

  <div class="ui-row ui-row--between">
    <div>
      <p class="kern-body" role="status">
        {{
          filters.q
            ? t('knowledge.search.resultsFor', { count: total, query: filters.q }, total)
            : t('knowledge.search.results', { count: total }, total)
        }}
      </p>
      <p v-if="filters.q && data?.semantic" class="kern-body kern-body--small ui-muted">
        {{ t('knowledge.search.semantic.used') }}
        {{ data.semantic.external ? t('knowledge.search.semantic.external') : '' }}
      </p>
    </div>
    <p v-if="filters.tag" class="ui-row">
      <UiBadge variant="info">{{ t('knowledge.search.tagFilter', { tag: filters.tag }) }}</UiBadge>
      <UiButton variant="tertiary" size="small" icon="close" @click="navigate({})">
        {{ t('knowledge.search.removeTag') }}
      </UiButton>
    </p>
  </div>

  <UiLoader v-if="loadState === 'pending' && !data" />
  <template v-else-if="total === 0">
    <UiEmptyState v-if="hasFilters" icon="search" :title="t('knowledge.empty.noResults.title')">
      <p>{{ t('knowledge.empty.noResults.text') }}</p>
      <template #actions>
        <UiButton variant="secondary" icon="refresh" @click="reset">{{
          t('knowledge.search.reset')
        }}</UiButton>
      </template>
    </UiEmptyState>
    <UiEmptyState v-else icon="menu-book" :title="t('knowledge.empty.noArticles.title')">
      <p>
        {{
          canManage
            ? t('knowledge.empty.noArticles.advisory')
            : t('knowledge.empty.noArticles.founder')
        }}
      </p>
      <template v-if="canManage" #actions>
        <UiButton to="/wissen/neu" icon="add">{{ t('knowledge.actions.create') }}</UiButton>
        <UiButton variant="secondary" to="/wissen/import" icon="upload">{{
          t('knowledge.actions.import')
        }}</UiButton>
      </template>
    </UiEmptyState>
  </template>

  <template v-else-if="data">
    <ul class="ui-plain-list kb-results">
      <li v-for="item in data.items" :key="item.id" class="kb-result">
        <KnowledgeArticleBadges :article="item" />
        <h2 class="kb-result__title">
          <NuxtLink :to="`/wissen/${item.slug}`" class="kern-link kern-link--no-visited-state">
            {{ item.title }}
          </NuxtLink>
        </h2>
        <p class="kern-body kb-result__excerpt"><KnowledgeHighlight :text="item.excerpt" /></p>
        <p v-if="item.match === 'meaning'" class="kern-body kern-body--small ui-muted">
          <UiIcon name="auto-awesome" size="sm" />
          {{ t('knowledge.search.semantic.meaningOnly') }}
        </p>
        <KnowledgeLinkBadges :links="item.links" />
        <ul
          v-if="item.tags.length"
          class="ui-plain-list ui-row"
          :aria-label="t('knowledge.article.tags')"
        >
          <li v-for="tag in item.tags" :key="tag">
            <NuxtLink
              :to="{ query: { ...route.query, schlagwort: tag, seite: undefined } }"
              class="kern-link kern-link--no-visited-state kb-tag"
            >
              #{{ tag }}
            </NuxtLink>
          </li>
        </ul>
      </li>
    </ul>
    <UiPagination v-model:page="page" :page-size="data.pageSize" :total="data.total" />
  </template>
</template>
