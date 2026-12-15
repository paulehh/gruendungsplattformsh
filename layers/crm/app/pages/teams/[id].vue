<script setup lang="ts">
import type { TeamDetailDto } from '#layers/core/shared/schemas'
import type { CrmMetaDto } from '#layers/crm/shared/schemas'

definePageMeta({ module: 'crm', access: 'crm.board.read' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { can } = usePermissions()
const { teamTabs } = useNavigation()
const { teamStatusVariant } = useCrmFormat()

const teamId = computed(() => String(route.params.id))
const {
  data: team,
  error,
  refresh,
} = await useFetch<TeamDetailDto>(() => `/api/teams/${teamId.value}`)
if (error.value || !team.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 404, fatal: true })
}
const { data: meta } = await useFetch<CrmMetaDto>('/api/crm/meta')

useHead({ title: () => team.value?.name ?? t('crm.teams.title') })

// Tabs come from the module registry: every module can contribute one.
const tabs = computed(() => teamTabs.value.map((tab) => ({ id: tab.id, label: t(tab.labelKey) })))
const activeTab = computed<string>({
  get: () => {
    const wanted = String(route.query.tab ?? '')
    return teamTabs.value.some((tab) => tab.id === wanted) ? wanted : (teamTabs.value[0]?.id ?? '')
  },
  set: (value) => {
    router.replace({ query: { ...route.query, tab: value } })
  },
})
const activeComponent = computed(
  () => teamTabs.value.find((tab) => tab.id === activeTab.value)?.component,
)

// Modules per team (M15): the advisory team sees every tab, the team only
// those of its modules – say so on the tabs the team does not see.
const { data: teamModules } = await useTeamModules(teamId)
const hiddenFromTeam = computed(() => {
  const moduleId = teamTabs.value.find((tab) => tab.id === activeTab.value)?.moduleId
  return teamModules.value.find((mod) => mod.id === moduleId && !mod.enabled) ?? null
})

const editOpen = ref(false)
// Admins delete archived teams for good (M3).
const deleteOpen = ref(false)
const canDelete = computed(
  () => team.value?.status === 'archived' && can('core.team.delete', { teamId: team.value.id }),
)
</script>

<template>
  <template v-if="team">
    <UiPageHeader
      :title="team.name"
      :lead="team.tagline"
      back-to="/teams"
      :back-label="t('crm.team.back')"
    >
      <template v-if="can('core.team.manage', { teamId: team.id })" #actions>
        <UiButton variant="secondary" icon="edit" @click="editOpen = true">{{
          t('crm.team.edit')
        }}</UiButton>
        <UiButton
          v-if="canDelete"
          variant="secondary"
          icon="delete-forever"
          @click="deleteOpen = true"
        >
          {{ t('crm.teamDelete.button') }}
        </UiButton>
      </template>
    </UiPageHeader>
    <div class="ui-row">
      <UiBadge v-if="team.phaseName" variant="info">{{ team.phaseName }}</UiBadge>
      <UiBadge :variant="teamStatusVariant(team.status)">{{
        t(`core.teamStatus.${team.status}`)
      }}</UiBadge>
    </div>

    <UiTabs v-if="tabs.length" v-model="activeTab" :tabs="tabs" :label="t('crm.team.tabsLabel')">
      <UiAlert
        v-if="hiddenFromTeam"
        variant="info"
        class="crm-tab-notice"
        :title="t('crm.team.moduleHidden.title')"
      >
        <p class="kern-body">
          {{ t('crm.team.moduleHidden.text', { name: t(hiddenFromTeam.nameKey) }) }}
        </p>
      </UiAlert>
      <!-- Tab components may load data in an async setup. -->
      <Suspense :key="activeTab">
        <component :is="activeComponent" :team-id="team.id" />
        <template #fallback><UiLoader /></template>
      </Suspense>
    </UiTabs>

    <CrmTeamDialog v-model:open="editOpen" :meta="meta" :team="team" @saved="refresh()" />
    <CrmTeamDeleteDialog
      v-if="canDelete"
      v-model:open="deleteOpen"
      :team="team"
      @deleted="router.push('/teams')"
    />
  </template>
</template>

<style scoped>
.crm-tab-notice {
  margin-block-end: var(--kern-metric-space-large);
}
</style>
