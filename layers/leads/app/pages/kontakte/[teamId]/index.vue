<script setup lang="ts">
import type { LeadsTeamDto } from '#layers/leads/shared/schemas'

definePageMeta({ module: 'leads', access: 'leads.contact.read' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { can, isAdvisoryTeam } = usePermissions()
const teamId = computed(() => String(route.params.teamId))

const { data, error, refresh } = await useFetch<LeadsTeamDto>(
  () => `/api/leads/teams/${teamId.value}`,
)
if (error.value || !data.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: error.value?.statusMessage,
  })
}
useHead({ title: () => `${t('leads.title')} – ${data.value?.team.name ?? ''}` })

const canManage = computed(() => can('leads.contact.manage', { teamId: teamId.value }))

// The chosen view lives in the URL so it survives reloads and can be shared.
const view = computed<string>({
  get: () => (route.query.ansicht === 'kanban' ? 'kanban' : 'liste'),
  set: (value) => {
    router.replace({
      query: { ...route.query, ansicht: value === 'kanban' ? 'kanban' : undefined },
    })
  },
})
const tabs = computed(() => [
  { id: 'liste', label: t('leads.team.views.list') },
  { id: 'kanban', label: t('leads.team.views.board') },
])

const createOpen = ref(false)
const stagesOpen = ref(false)
const reloadKey = ref(0)

async function onSaved() {
  await refresh()
  reloadKey.value++
}
</script>

<template>
  <template v-if="data">
    <UiPageHeader
      :title="`${t('leads.title')}: ${data.team.name}`"
      :lead="
        canManage
          ? t('leads.team.lead', { team: data.team.name })
          : t('leads.team.leadReadOnly', { team: data.team.name })
      "
      :back-to="isAdvisoryTeam ? `/teams/${teamId}?tab=leads` : undefined"
      :back-label="isAdvisoryTeam ? t('leads.team.back') : undefined"
    >
      <template v-if="canManage" #actions>
        <UiButton icon="person-add" @click="createOpen = true">
          {{ t('leads.team.create') }}
        </UiButton>
        <UiButton variant="secondary" icon="view-kanban" @click="stagesOpen = true">
          {{ data.stages.length ? t('leads.team.editStages') : t('leads.team.setupStages') }}
        </UiButton>
      </template>
    </UiPageHeader>

    <UiAlert v-if="canManage" variant="info" :title="t('leads.team.privacy')" />

    <UiTabs v-model="view" :tabs="tabs" :label="t('leads.team.views.label')">
      <!-- Both views load their data in an async setup. -->
      <Suspense :key="view">
        <LeadsContactList
          v-if="view === 'liste'"
          :team-id="teamId"
          :team-name="data.team.name"
          :stages="data.stages"
          :can-manage="canManage"
          :reload-key="reloadKey"
          @create="createOpen = true"
        />
        <LeadsBoard
          v-else
          :team-id="teamId"
          :team-name="data.team.name"
          :readonly="!canManage"
          :reload-key="reloadKey"
          @setup="stagesOpen = true"
        />
        <template #fallback><UiLoader /></template>
      </Suspense>
    </UiTabs>

    <template v-if="canManage">
      <LeadsContactDialog
        v-model:open="createOpen"
        :team-id="teamId"
        :stages="data.stages"
        @saved="onSaved"
      />
      <LeadsStagesDialog
        v-model:open="stagesOpen"
        :team-id="teamId"
        :stages="data.stages"
        @saved="onSaved"
      />
    </template>
  </template>
</template>
