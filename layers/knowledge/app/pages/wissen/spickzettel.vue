<script setup lang="ts">
import type {
  ArticleDetailDto,
  CategoryListDto,
  FaqEntryDto,
  FaqListDto,
} from '#layers/knowledge/shared/schemas'

/**
 * Cheat sheet of the advisory team (D9): short answers to questions that come
 * up again and again – compact, searchable, advisory team only. Entries are
 * articles of type `faq`, so the assistant finds them as well.
 */
definePageMeta({ module: 'knowledge', access: 'knowledge.faq.read' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const apiError = useApiError()
const { canAccess } = usePermissions()
useHead({ title: () => t('knowledge.faq.title') })

const canManage = computed(() => canAccess('knowledge.article.manage'))

const q = computed(() => {
  const value = route.query.q
  return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 200) || ''
})
const { data, refresh, status } = await useFetch<FaqListDto>('/api/knowledge/faq', {
  query: computed(() => ({ q: q.value || undefined })),
})
const { data: categories } = await useFetch<CategoryListDto>('/api/knowledge/categories')

const search = ref(q.value)
watch(q, (value) => (search.value = value))
const submit = () => router.push({ query: { q: search.value.trim() || undefined } })
const reset = () => router.push({ query: {} })

const total = computed(() => data.value?.total ?? 0)

const dialogOpen = ref(false)
const editing = ref<FaqEntryDto | null>(null)
function create() {
  editing.value = null
  dialogOpen.value = true
}
function edit(entry: FaqEntryDto) {
  editing.value = entry
  dialogOpen.value = true
}
async function saved(entry: ArticleDetailDto) {
  toast.success(t('knowledge.faq.saved', { question: entry.title }))
  await refresh()
}
async function remove(entry: FaqEntryDto) {
  if (!window.confirm(t('knowledge.faq.deleteConfirm', { question: entry.question }))) return
  try {
    await $fetch(`/api/knowledge/articles/${entry.id}`, { method: 'DELETE' })
    toast.success(t('knowledge.faq.deleted'))
  } catch (error) {
    toast.error(apiError(error))
  }
  await refresh()
}
</script>

<template>
  <UiPageHeader :title="t('knowledge.faq.title')" :lead="t('knowledge.faq.lead')">
    <template v-if="canManage" #actions>
      <UiButton icon="add" @click="create">{{ t('knowledge.faq.create') }}</UiButton>
    </template>
  </UiPageHeader>

  <form
    class="kb-search"
    role="search"
    :aria-label="t('knowledge.faq.searchLabel')"
    @submit.prevent="submit"
  >
    <UiInput
      v-model="search"
      class="kb-search__query"
      type="search"
      :label="t('knowledge.faq.searchLabel')"
      :hint="t('knowledge.faq.searchHint')"
      :maxlength="200"
      hide-optional
    />
    <div class="kb-search__actions">
      <UiButton type="submit" icon="search">{{ t('knowledge.search.submit') }}</UiButton>
      <UiButton v-if="q" variant="tertiary" icon="refresh" @click="reset">
        {{ t('knowledge.faq.reset') }}
      </UiButton>
    </div>
  </form>

  <p class="kern-body" role="status">
    {{
      q
        ? t('knowledge.faq.resultsFor', { count: total, query: q }, total)
        : t('knowledge.faq.results', { count: total }, total)
    }}
  </p>

  <UiLoader v-if="status === 'pending' && !data" />
  <template v-else-if="total === 0">
    <UiEmptyState v-if="q" icon="search" :title="t('knowledge.empty.noResults.title')">
      <p>{{ t('knowledge.faq.noResults') }}</p>
      <template #actions>
        <UiButton variant="secondary" icon="refresh" @click="reset">{{
          t('knowledge.faq.reset')
        }}</UiButton>
      </template>
    </UiEmptyState>
    <UiEmptyState v-else icon="lightbulb" :title="t('knowledge.faq.empty.title')">
      <p>{{ t('knowledge.faq.empty.text') }}</p>
      <template v-if="canManage" #actions>
        <UiButton icon="add" @click="create">{{ t('knowledge.faq.create') }}</UiButton>
      </template>
    </UiEmptyState>
  </template>

  <div v-else-if="data" class="ui-stack ui-stack--lg">
    <section
      v-for="group in data.groups"
      :key="group.categoryId ?? 'none'"
      class="ui-stack ui-stack--sm"
    >
      <h2 class="kern-title kern-title--medium">
        {{ group.categoryName ?? t('knowledge.faq.noCategory') }}
      </h2>
      <ul class="ui-plain-list kb-faq">
        <li v-for="entry in group.entries" :key="entry.id">
          <!-- Search hits are open, so the answers can be read at a glance. -->
          <details class="kern-details kb-faq__entry" :open="Boolean(q) || undefined">
            <summary class="kern-details__header">
              <span class="kern-title">{{ entry.question }}</span>
            </summary>
            <div class="kern-details__body ui-stack ui-stack--sm">
              <UiBadge v-if="entry.status === 'draft'" variant="warning">{{
                t('knowledge.status.draft')
              }}</UiBadge>
              <UiMarkdown :source="entry.answer" />
              <div class="ui-row">
                <UiButton
                  variant="tertiary"
                  size="small"
                  icon="description"
                  :to="`/wissen/${entry.slug}`"
                  :aria-label="`${t('knowledge.faq.open')}: ${entry.question}`"
                >
                  {{ t('knowledge.faq.open') }}
                </UiButton>
                <template v-if="canManage">
                  <UiButton
                    variant="tertiary"
                    size="small"
                    icon="edit"
                    :aria-label="`${t('knowledge.actions.edit')}: ${entry.question}`"
                    @click="edit(entry)"
                  >
                    {{ t('knowledge.actions.edit') }}
                  </UiButton>
                  <UiButton
                    variant="tertiary"
                    size="small"
                    icon="delete"
                    :aria-label="`${t('knowledge.faq.delete')}: ${entry.question}`"
                    @click="remove(entry)"
                  >
                    {{ t('knowledge.faq.delete') }}
                  </UiButton>
                </template>
              </div>
            </div>
          </details>
        </li>
      </ul>
    </section>
  </div>

  <KnowledgeFaqDialog
    v-if="canManage"
    v-model:open="dialogOpen"
    :entry="editing"
    :categories="categories ?? null"
    @saved="saved"
  />
</template>
