<script setup lang="ts">
import type { CrmMetaDto } from '#layers/crm/shared/schemas'

definePageMeta({ module: 'crm', access: 'crm.board.read' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { can } = usePermissions()
useHead({ title: () => t('crm.teams.title') })

// The chosen view lives in the URL so it survives reloads and can be shared.
const view = computed<string>({
  get: () => (route.query.ansicht === 'kanban' ? 'kanban' : 'tabelle'),
  set: (value) => {
    router.replace({
      query: { ...route.query, ansicht: value === 'kanban' ? 'kanban' : undefined },
    })
  },
})
const tabs = computed(() => [
  { id: 'tabelle', label: t('crm.teams.views.table') },
  { id: 'kanban', label: t('crm.teams.views.kanban') },
])

const { data: meta } = await useFetch<CrmMetaDto>('/api/crm/meta')

const createOpen = ref(false)
const reloadKey = ref(0)
</script>

<template>
  <UiPageHeader :title="t('crm.teams.title')" :lead="t('crm.teams.lead')">
    <template v-if="can('core.team.manage')" #actions>
      <UiButton icon="add" @click="createOpen = true">{{ t('crm.teams.create') }}</UiButton>
    </template>
  </UiPageHeader>

  <UiTabs v-model="view" :tabs="tabs" :label="t('crm.teams.views.label')">
    <!-- Both views load their data in an async setup. -->
    <Suspense :key="view">
      <CrmTeamTable v-if="view === 'tabelle'" :meta="meta" :reload-key="reloadKey" />
      <CrmKanban v-else :reload-key="reloadKey" />
      <template #fallback><UiLoader /></template>
    </Suspense>
  </UiTabs>

  <CrmTeamDialog v-model:open="createOpen" :meta="meta" @saved="reloadKey++" />
</template>
