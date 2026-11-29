<script setup lang="ts">
import type { FinanceTeamDto } from '#layers/finance/shared/schemas'

definePageMeta({ module: 'finance', access: 'finance.plan.read' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { can, isAdvisoryTeam } = usePermissions()
const teamId = computed(() => String(route.params.teamId))

const { data, error, refresh } = await useFetch<FinanceTeamDto>(
  () => `/api/finance/teams/${teamId.value}`,
)
if (error.value || !data.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: error.value?.statusMessage,
  })
}
useHead({ title: () => `${t('finance.title')} – ${data.value?.team.name ?? ''}` })

const canManage = computed(() => can('finance.plan.manage', { teamId: teamId.value }))
const { scenarios } = useFinanceProjection(data)
const exportOpen = ref(false)

const VIEWS = ['planung', 'szenarien', 'preise'] as const
type View = (typeof VIEWS)[number]

// The chosen view lives in the URL so it survives reloads and can be shared.
const view = computed<string>({
  get: () => {
    const value = String(route.query.ansicht ?? '')
    return (VIEWS as readonly string[]).includes(value) ? value : VIEWS[0]
  },
  set: (value) => {
    router.replace({
      query: { ...route.query, ansicht: value === VIEWS[0] ? undefined : value },
    })
  },
})
const tabs = computed(() => VIEWS.map((id: View) => ({ id, label: t(`finance.views.${id}`) })))
</script>

<template>
  <template v-if="data">
    <UiPageHeader
      :title="`${t('finance.title')}: ${data.team.name}`"
      :lead="
        canManage
          ? t('finance.team.lead', { team: data.team.name })
          : t('finance.team.leadReadOnly', { team: data.team.name })
      "
      :back-to="isAdvisoryTeam ? `/teams/${teamId}?tab=finance` : undefined"
      :back-label="isAdvisoryTeam ? t('finance.team.back') : undefined"
    >
      <template v-if="data.plan" #actions>
        <UiButton variant="secondary" icon="download" @click="exportOpen = true">
          {{ t('finance.export.button') }}
        </UiButton>
      </template>
    </UiPageHeader>

    <UiTabs v-model="view" :tabs="tabs" :label="t('finance.views.label')">
      <FinancePlanView
        v-if="view === 'planung'"
        :data="data"
        :projection="scenarios?.base ?? null"
        :can-manage="canManage"
        @changed="refresh()"
      />
      <FinanceScenarios
        v-else-if="view === 'szenarien'"
        :data="data"
        :scenarios="scenarios"
        :can-manage="canManage"
        @changed="refresh()"
      />
      <FinancePriceModels
        v-else-if="view === 'preise'"
        :team-id="teamId"
        :team-name="data.team.name"
        :models="data.priceModels"
        :can-manage="canManage"
        @changed="refresh()"
      />
    </UiTabs>
    <FinanceExportDialog v-model:open="exportOpen" :team-id="teamId" />
  </template>
</template>
