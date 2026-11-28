<script setup lang="ts">
import type { LeadsContactPageDto, LeadsStageDto } from '#layers/leads/shared/schemas'
import { CONTACT_SORTS, LEADS_CONTACT_KINDS } from '#layers/leads/shared/schemas'

/** List view of a team's contacts: search, filters, sorting and pages. */
const props = defineProps<{
  teamId: string
  teamName: string
  stages: LeadsStageDto[]
  canManage: boolean
  reloadKey?: number
}>()
const emit = defineEmits<{ create: [] }>()

const { t } = useI18n()

const search = ref('')
const appliedSearch = ref('')
const kind = ref('')
const stage = ref('')
const sort = ref<string>('name')
const page = ref(1)

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    appliedSearch.value = value.trim()
  }, 300)
})
watch([appliedSearch, kind, stage, sort], () => {
  page.value = 1
})
const hasFilters = computed(() => Boolean(appliedSearch.value || kind.value || stage.value))
function resetFilters() {
  search.value = ''
  appliedSearch.value = ''
  kind.value = ''
  stage.value = ''
}

const query = computed(() => ({
  page: page.value,
  q: appliedSearch.value || undefined,
  kind: kind.value || undefined,
  stage: stage.value || undefined,
  sort: sort.value,
}))
// Awaited: the server renders the rows (watchers do not run during SSR).
const { data, refresh } = await useFetch<LeadsContactPageDto>(
  () => `/api/leads/teams/${props.teamId}/contacts`,
  { query, default: () => ({ items: [], total: 0, page: 1, pageSize: 25 }) },
)
watch(
  () => props.reloadKey,
  () => refresh(),
)

const kindOptions = computed(() =>
  LEADS_CONTACT_KINDS.map((value) => ({ value, label: t(`leads.kinds.${value}`) })),
)
const stageOptions = computed(() => [
  ...props.stages.map((entry) => ({ value: entry.id, label: entry.name })),
  { value: 'none', label: t('leads.list.noStage') },
])
const sortOptions = computed(() =>
  CONTACT_SORTS.map((value) => ({ value, label: t(`leads.list.sorts.${value}`) })),
)
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div role="search" class="leads-filters" :aria-label="t('leads.list.filters')">
      <UiInput v-model="search" type="search" :label="t('leads.list.search')" hide-optional />
      <UiSelect
        v-model="kind"
        :label="t('leads.list.kind')"
        :options="kindOptions"
        :placeholder="t('leads.list.allKinds')"
        hide-optional
      />
      <UiSelect
        v-model="stage"
        :label="t('leads.list.stage')"
        :options="stageOptions"
        :placeholder="t('leads.list.allStages')"
        hide-optional
      />
      <UiSelect
        v-model="sort"
        :label="t('leads.list.sort')"
        :options="sortOptions"
        hide-optional
        required
      />
      <div v-if="hasFilters">
        <UiButton variant="tertiary" icon="close" @click="resetFilters">
          {{ t('leads.list.reset') }}
        </UiButton>
      </div>
    </div>

    <UiEmptyState
      v-if="data.total === 0 && !hasFilters"
      icon="contacts"
      :title="t('leads.list.empty.title')"
    >
      <p>{{ canManage ? t('leads.list.empty.text') : t('leads.list.empty.readOnly') }}</p>
      <template v-if="canManage" #actions>
        <UiButton icon="person-add" @click="emit('create')">{{ t('leads.team.create') }}</UiButton>
      </template>
    </UiEmptyState>
    <UiEmptyState v-else-if="data.total === 0" icon="search" :title="t('leads.list.noMatch.title')">
      <p>{{ t('leads.list.noMatch.text') }}</p>
      <template #actions>
        <UiButton variant="secondary" @click="resetFilters">{{ t('leads.list.reset') }}</UiButton>
      </template>
    </UiEmptyState>
    <template v-else>
      <LeadsContactsTable
        :contacts="data.items"
        :caption="t('leads.list.caption', { team: teamName })"
      />
      <UiPagination v-model:page="page" :page-size="data.pageSize" :total="data.total" />
    </template>
  </div>
</template>
