<script setup lang="ts">
definePageMeta({ module: 'finance', access: 'finance.plan.read' })

const { t } = useI18n()
const { isAdvisoryTeam, teamsWithModule } = usePermissions()
useHead({ title: () => t('finance.title') })

// Only teams that have the module (M15).
const myTeams = computed(() => teamsWithModule('finance'))

// Founders work on their own team's plan; with one team they land there directly.
if (!isAdvisoryTeam.value && myTeams.value.length === 1) {
  await navigateTo(`/finanzen/${myTeams.value[0]!.id}`, { replace: true })
}

const { data: teams } = await useFetch<Array<{ id: string; name: string }>>('/api/teams', {
  default: () => [],
  immediate: isAdvisoryTeam.value,
})
const list = computed(() => (isAdvisoryTeam.value ? teams.value : myTeams.value))
</script>

<template>
  <UiPageHeader
    :title="t('finance.title')"
    :lead="isAdvisoryTeam ? t('finance.overview.leadAdvisory') : t('finance.overview.lead')"
  />
  <UiEmptyState v-if="list.length === 0" icon="payments" :title="t('finance.overview.empty.title')">
    <p>{{ t('finance.overview.empty.text') }}</p>
  </UiEmptyState>
  <section v-else class="ui-stack" aria-labelledby="finance-teams">
    <h2 id="finance-teams" class="kern-heading-small">
      {{ isAdvisoryTeam ? t('finance.overview.allTeams') : t('finance.overview.teams') }}
    </h2>
    <ul class="ui-plain-list ui-stack ui-stack--sm">
      <li v-for="team in list" :key="team.id">
        <NuxtLink :to="`/finanzen/${team.id}`" class="kern-link">{{ team.name }}</NuxtLink>
      </li>
    </ul>
  </section>
</template>
