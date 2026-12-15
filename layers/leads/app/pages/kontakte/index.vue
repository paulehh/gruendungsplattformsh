<script setup lang="ts">
definePageMeta({ module: 'leads', access: 'leads.contact.read' })

const { t } = useI18n()
const { isAdvisoryTeam, teamsWithModule } = usePermissions()
useHead({ title: () => t('leads.title') })

// Only teams that have the module (M15).
const myTeams = computed(() => teamsWithModule('leads'))

// Founders work on their own team's page; with one team they land there directly.
if (!isAdvisoryTeam.value && myTeams.value.length === 1) {
  await navigateTo(`/kontakte/${myTeams.value[0]!.id}`, { replace: true })
}

const { data: teams } = await useFetch<Array<{ id: string; name: string }>>('/api/teams', {
  default: () => [],
  immediate: isAdvisoryTeam.value,
})
const list = computed(() => (isAdvisoryTeam.value ? teams.value : myTeams.value))
</script>

<template>
  <UiPageHeader
    :title="t('leads.title')"
    :lead="isAdvisoryTeam ? t('leads.overview.leadAdvisory') : t('leads.overview.lead')"
  />
  <UiEmptyState v-if="list.length === 0" icon="contacts" :title="t('leads.overview.empty.title')">
    <p>{{ t('leads.overview.empty.text') }}</p>
  </UiEmptyState>
  <section v-else class="ui-stack" aria-labelledby="leads-teams">
    <h2 id="leads-teams" class="kern-heading-small">
      {{ isAdvisoryTeam ? t('leads.overview.allTeams') : t('leads.overview.teams') }}
    </h2>
    <ul class="ui-plain-list ui-stack ui-stack--sm">
      <li v-for="team in list" :key="team.id">
        <NuxtLink :to="`/kontakte/${team.id}`" class="kern-link">{{ team.name }}</NuxtLink>
      </li>
    </ul>
  </section>
</template>
