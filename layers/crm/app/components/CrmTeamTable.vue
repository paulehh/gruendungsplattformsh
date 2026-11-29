<script setup lang="ts">
import type { ColumnVisibilityState, SortingState, Updater } from '@tanstack/vue-table'
import {
  columnVisibilityFeature,
  createColumnHelper,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from '@tanstack/vue-table'
import { TEAM_STATUSES } from '#layers/core/shared/schemas'
import type { CrmMetaDto, CrmTeamListDto, CrmTeamRow } from '#layers/crm/shared/schemas'
import { LIST_EXPORT_LIMIT } from '#layers/transfer/shared/schemas'

/**
 * Team table. Sorting, filtering and pagination happen on the server; TanStack
 * Table keeps the column model, the sorting state and the column visibility.
 */
const props = defineProps<{
  meta: CrmMetaDto | null | undefined
  /** Change to reload the data (e.g. after a team was created). */
  reloadKey?: number
}>()

const { t } = useI18n()
const format = useFormat()
const { teamStatusVariant } = useCrmFormat()

const PAGE_SIZE = 10
const STORAGE_KEY = 'gp:crm:team-columns'
const NUMERIC = new Set(['memberCount', 'openTaskCount'])

// --- filters and server query -------------------------------------------------
const search = ref('')
const appliedSearch = ref('')
const phaseId = ref('')
const status = ref('')
const page = ref(1)
const sorting = ref<SortingState>([{ id: 'name', desc: false }])
const columnVisibility = ref<ColumnVisibilityState>({ createdAt: false })

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    appliedSearch.value = value.trim()
  }, 300)
})
watch([appliedSearch, phaseId, status], () => {
  page.value = 1
})

const query = computed(() => ({
  page: page.value,
  pageSize: PAGE_SIZE,
  sort: sorting.value[0]?.id ?? 'name',
  order: sorting.value[0]?.desc ? 'desc' : 'asc',
  q: appliedSearch.value || undefined,
  phaseId: phaseId.value || undefined,
  status: status.value || undefined,
}))
// Awaited: the table model below is created with the first page already
// loaded, so the server renders the rows (watchers do not run during SSR).
const {
  data,
  status: fetchStatus,
  refresh,
} = await useFetch<CrmTeamListDto>('/api/crm/teams', {
  query,
  default: () => ({ items: [], total: 0 }),
})
watch(
  () => props.reloadKey,
  () => refresh(),
)

// The export takes every team matching search and filters, not only this page.
const exportOpen = ref(false)
const exportHref = computed(() => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query.value)) {
    if (key !== 'page' && key !== 'pageSize' && value !== undefined) params.set(key, String(value))
  }
  return `/api/crm/teams/export?${params}`
})

const hasFilters = computed(() => Boolean(appliedSearch.value || phaseId.value || status.value))
function resetFilters() {
  search.value = ''
  appliedSearch.value = ''
  phaseId.value = ''
  status.value = ''
}

// --- table model ----------------------------------------------------------------
const features = tableFeatures({ rowSortingFeature, columnVisibilityFeature })
const helper = createColumnHelper<typeof features, CrmTeamRow>()
// Column ids are the sort fields the API understands.
const columns = helper.columns([
  helper.accessor('name', { id: 'name', enableHiding: false }),
  helper.accessor('phaseName', { id: 'phase' }),
  helper.accessor('universityName', { id: 'university' }),
  helper.accessor('leadAdvisorName', { id: 'leadAdvisor' }),
  helper.accessor('status', { id: 'status' }),
  helper.accessor('memberCount', { id: 'memberCount' }),
  helper.accessor('openTaskCount', { id: 'openTaskCount' }),
  helper.accessor('createdAt', { id: 'createdAt' }),
])

function apply<T>(updater: Updater<T>, current: T): T {
  return typeof updater === 'function' ? (updater as (old: T) => T)(current) : updater
}

const table = useTable({
  features,
  columns,
  data: computed(() => data.value.items),
  state: computed(() => ({ sorting: sorting.value, columnVisibility: columnVisibility.value })),
  getRowId: (row: CrmTeamRow) => row.id,
  manualSorting: true,
  enableMultiSort: false,
  enableSortingRemoval: false,
  onSortingChange: (updater) => {
    sorting.value = apply(updater, sorting.value)
    page.value = 1
  },
  onColumnVisibilityChange: (updater) => {
    columnVisibility.value = apply(updater, columnVisibility.value)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(columnVisibility.value))
  },
})

// The personal column choice is restored after hydration (no SSR mismatch).
onMounted(() => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (stored && typeof stored === 'object') columnVisibility.value = stored
  } catch {
    localStorage.removeItem(STORAGE_KEY)
  }
})

const label = (columnId: string) => t(`crm.teams.columns.${columnId}`)
function ariaSort(sorted: false | 'asc' | 'desc') {
  return sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'
}

const statusOptions = TEAM_STATUSES.map((value) => ({
  value,
  label: t(`core.teamStatus.${value}`),
}))
const phaseOptions = computed(() =>
  (props.meta?.phases ?? []).map((phase) => ({ value: phase.id, label: phase.name })),
)
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div class="crm-filters">
      <UiInput
        v-model="search"
        type="search"
        :label="t('crm.teams.table.search')"
        :placeholder="t('crm.teams.table.searchPlaceholder')"
        hide-optional
      />
      <UiSelect
        v-model="phaseId"
        :label="t('crm.teams.table.filterPhase')"
        :options="phaseOptions"
        :placeholder="t('crm.teams.table.allPhases')"
        hide-optional
      />
      <UiSelect
        v-model="status"
        :label="t('crm.teams.table.filterStatus')"
        :options="statusOptions"
        :placeholder="t('crm.teams.table.allStatuses')"
        hide-optional
      />
      <UiButton v-if="hasFilters" variant="tertiary" icon="close" @click="resetFilters">
        {{ t('crm.teams.table.resetFilters') }}
      </UiButton>
      <UiButton
        class="crm-filters__action"
        variant="secondary"
        icon="download"
        @click="exportOpen = true"
      >
        {{ t('crm.listExport.button') }}
      </UiButton>
    </div>

    <details class="kern-details crm-columns">
      <summary class="kern-details__header">
        <span class="kern-title">{{ t('crm.teams.table.configureColumns') }}</span>
      </summary>
      <div class="kern-details__body crm-columns__list">
        <UiCheckbox
          v-for="column in table.getAllLeafColumns().filter((item) => item.getCanHide())"
          :key="column.id"
          :model-value="column.getIsVisible()"
          :label="label(column.id)"
          @update:model-value="column.toggleVisibility($event)"
        />
      </div>
    </details>

    <UiLoader v-if="fetchStatus === 'pending' && !data.items.length" />
    <UiEmptyState
      v-else-if="!data.items.length && hasFilters"
      icon="search"
      :title="t('crm.teams.table.emptyFiltered.title')"
    >
      <p>{{ t('crm.teams.table.emptyFiltered.text') }}</p>
      <template #actions>
        <UiButton variant="secondary" @click="resetFilters">{{
          t('crm.teams.table.resetFilters')
        }}</UiButton>
      </template>
    </UiEmptyState>
    <UiEmptyState
      v-else-if="!data.items.length"
      icon="groups"
      :title="t('crm.teams.table.empty.title')"
    >
      <p>{{ t('crm.teams.table.empty.text') }}</p>
    </UiEmptyState>

    <template v-else>
      <div class="ui-table-wrap">
        <table class="kern-table">
          <caption class="kern-sr-only">
            {{
              t('crm.teams.table.caption')
            }}
          </caption>
          <thead class="kern-table__head">
            <tr v-for="group in table.getHeaderGroups()" :key="group.id" class="kern-table__row">
              <th
                v-for="header in group.headers"
                :key="header.id"
                scope="col"
                class="kern-table__header"
                :class="{ 'kern-table__header--numeric': NUMERIC.has(header.column.id) }"
                :aria-sort="ariaSort(header.column.getIsSorted())"
              >
                <button type="button" class="ui-sort-button" @click="header.column.toggleSorting()">
                  <span class="kern-sr-only">{{
                    t('crm.teams.table.sortBy', { column: label(header.column.id) })
                  }}</span>
                  <span aria-hidden="true">{{ label(header.column.id) }}</span>
                  <UiIcon
                    :name="header.column.getIsSorted() ? 'expand-more' : 'swap-vert'"
                    size="sm"
                    class="crm-sort-icon"
                    :class="{
                      'crm-sort-icon--asc': header.column.getIsSorted() === 'asc',
                      'crm-sort-icon--idle': !header.column.getIsSorted(),
                    }"
                  />
                </button>
              </th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr v-for="row in table.getRowModel().rows" :key="row.id" class="kern-table__row">
              <template v-for="cell in row.getVisibleCells()" :key="cell.id">
                <th
                  v-if="cell.column.id === 'name'"
                  scope="row"
                  class="kern-table__cell crm-table__name"
                >
                  <NuxtLink
                    :to="`/teams/${row.original.id}`"
                    class="kern-link kern-link--no-visited-state"
                  >
                    {{ row.original.name }}
                  </NuxtLink>
                  <span v-if="row.original.tagline" class="kern-body kern-body--small ui-muted">
                    {{ row.original.tagline }}
                  </span>
                </th>
                <td v-else-if="cell.column.id === 'status'" class="kern-table__cell">
                  <UiBadge :variant="teamStatusVariant(row.original.status)">
                    {{ t(`core.teamStatus.${row.original.status}`) }}
                  </UiBadge>
                </td>
                <td
                  v-else-if="NUMERIC.has(cell.column.id)"
                  class="kern-table__cell kern-table__cell--numeric"
                >
                  {{ cell.getValue() }}
                </td>
                <td v-else-if="cell.column.id === 'createdAt'" class="kern-table__cell ui-nowrap">
                  {{ format.date(row.original.createdAt) }}
                </td>
                <td v-else class="kern-table__cell">
                  {{ cell.getValue() ?? t('crm.teams.table.none') }}
                </td>
              </template>
            </tr>
          </tbody>
        </table>
      </div>
      <UiPagination v-model:page="page" :page-size="PAGE_SIZE" :total="data.total" />
    </template>

    <UiExportDialog
      v-model:open="exportOpen"
      :title="t('crm.listExport.teams.dialogTitle')"
      :hint="t('crm.listExport.teams.hint')"
      :href="exportHref"
      :count="data.total"
      :limit="LIST_EXPORT_LIMIT"
    />
  </div>
</template>
