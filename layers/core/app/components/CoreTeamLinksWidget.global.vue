<script setup lang="ts">
/** Start page of founders (N1): links to files the advisory team stored for their team. */
const { t } = useI18n()
const { teamsWithModule } = usePermissions()

const teams = computed(() => teamsWithModule('core'))
</script>

<template>
  <UiCard :title="t('core.links.team.widgetTitle')">
    <div class="ui-stack">
      <div v-for="team in teams" :key="team.id" class="ui-stack ui-stack--sm">
        <h3 v-if="teams.length > 1" class="kern-title kern-title--small">{{ team.name }}</h3>
        <CoreTeamLinks :team-id="team.id" :team-name="team.name" />
      </div>
    </div>
  </UiCard>
</template>
