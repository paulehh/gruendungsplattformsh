<script setup lang="ts">
import { IP_RIGHT_KINDS, IP_RIGHT_STATUSES } from '#layers/ip/shared/rights'
import type { IpRightPageDto, IpUpcomingDeadlineDto } from '#layers/ip/shared/schemas'

definePageMeta({ module: 'ip', access: 'ip.right.read' })

const { t } = useI18n()
const { isAdvisoryTeam, teamsWithModule } = usePermissions()
useHead({ title: () => t('ip.title') })

// Only teams that have the module (M15).
const myTeams = computed(() => teamsWithModule('ip'))

// Founders work on their own team's page; with one team they land there directly.
if (!isAdvisoryTeam.value && myTeams.value.length === 1) {
  await navigateTo(`/schutzrechte/${myTeams.value[0]!.id}`, { replace: true })
}

// --- filters (advisory team) -------------------------------------------------
const search = ref('')
const appliedSearch = ref('')
const teamId = ref('')
const kind = ref('')
const status = ref('')
const page = ref(1)

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    appliedSearch.value = value.trim()
  }, 300)
})
watch([appliedSearch, teamId, kind, status], () => {
  page.value = 1
})
const hasFilters = computed(() =>
  Boolean(appliedSearch.value || teamId.value || kind.value || status.value),
)
function resetFilters() {
  search.value = ''
  appliedSearch.value = ''
  teamId.value = ''
  kind.value = ''
  status.value = ''
}

const query = computed(() => ({
  page: page.value,
  q: appliedSearch.value || undefined,
  teamId: teamId.value || undefined,
  kind: kind.value || undefined,
  status: status.value || undefined,
}))
const { data } = await useFetch<IpRightPageDto>('/api/ip/rights', {
  query,
  default: () => ({ items: [], total: 0, page: 1, pageSize: 25 }),
  immediate: isAdvisoryTeam.value,
})
const { data: upcoming } = await useFetch<IpUpcomingDeadlineDto[]>('/api/ip/deadlines', {
  query: { days: 90, limit: 20 },
  default: () => [],
  immediate: isAdvisoryTeam.value,
})
const { data: teams } = await useFetch<Array<{ id: string; name: string }>>('/api/teams', {
  default: () => [],
  immediate: isAdvisoryTeam.value,
})

const teamOptions = computed(() =>
  teams.value.map((team) => ({ value: team.id, label: team.name })),
)
const kindOptions = IP_RIGHT_KINDS.map((value) => ({ value, label: t(`ip.kinds.${value}`) }))
const statusOptions = IP_RIGHT_STATUSES.map((value) => ({
  value,
  label: t(`ip.statuses.${value}`),
}))
</script>

<template>
  <UiPageHeader
    :title="t('ip.title')"
    :lead="isAdvisoryTeam ? t('ip.overview.leadAdvisory') : t('ip.overview.leadTeam')"
  />

  <!-- Founders with several teams (or none) -->
  <template v-if="!isAdvisoryTeam">
    <UiEmptyState v-if="myTeams.length === 0" icon="gavel" :title="t('ip.overview.empty.title')">
      <p>{{ t('ip.overview.empty.team') }}</p>
    </UiEmptyState>
    <section v-else class="ui-stack">
      <h2 class="kern-heading-small">{{ t('ip.overview.teams') }}</h2>
      <ul class="ui-plain-list ui-stack ui-stack--sm">
        <li v-for="team in myTeams" :key="team.id">
          <NuxtLink :to="`/schutzrechte/${team.id}`" class="kern-link">{{ team.name }}</NuxtLink>
        </li>
      </ul>
    </section>
  </template>

  <div v-else class="ip-overview">
    <section class="ui-stack ui-stack--lg ip-overview__main" aria-labelledby="ip-rights-heading">
      <h2 id="ip-rights-heading" class="kern-sr-only">{{ t('ip.overview.caption') }}</h2>
      <div role="search" class="ip-filters" :aria-label="t('ip.overview.filters')">
        <UiInput v-model="search" type="search" :label="t('ip.overview.search')" hide-optional />
        <UiSelect
          v-model="teamId"
          :label="t('ip.overview.team')"
          :options="teamOptions"
          :placeholder="t('ip.overview.allTeams')"
          hide-optional
        />
        <UiSelect
          v-model="kind"
          :label="t('ip.overview.kind')"
          :options="kindOptions"
          :placeholder="t('ip.overview.allKinds')"
          hide-optional
        />
        <UiSelect
          v-model="status"
          :label="t('ip.overview.status')"
          :options="statusOptions"
          :placeholder="t('ip.overview.allStatuses')"
          hide-optional
        />
        <UiButton v-if="hasFilters" variant="tertiary" icon="close" @click="resetFilters">
          {{ t('ip.overview.reset') }}
        </UiButton>
      </div>

      <p class="kern-body ui-muted" aria-live="polite">
        {{ t('ip.overview.count', { n: data.total }, data.total) }}
      </p>

      <UiEmptyState
        v-if="data.items.length === 0"
        icon="gavel"
        :title="t('ip.overview.empty.title')"
        :level="3"
      >
        <p>{{ hasFilters ? t('ip.overview.empty.filtered') : t('ip.overview.empty.advisory') }}</p>
      </UiEmptyState>
      <template v-else>
        <IpRightsTable :rights="data.items" :caption="t('ip.overview.caption')" show-team />
        <UiPagination v-model:page="page" :page-size="data.pageSize" :total="data.total" />
      </template>
    </section>

    <UiCard :title="t('ip.overview.upcoming')" class="ip-overview__aside">
      <IpUpcomingList
        v-if="upcoming.length"
        :deadlines="upcoming"
        :label="t('ip.overview.upcoming')"
        show-team
      />
      <p v-else class="kern-body ui-muted">{{ t('ip.widget.empty') }}</p>
    </UiCard>
  </div>
</template>
