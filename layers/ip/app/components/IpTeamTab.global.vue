<script setup lang="ts">
import type { IpTeamDto } from '#layers/ip/shared/schemas'

/** Team detail tab: the team's rights and upcoming deadlines. */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const { data } = await useFetch<IpTeamDto>(() => `/api/ip/teams/${props.teamId}`)
</script>

<template>
  <div v-if="data" class="ui-stack ui-stack--lg">
    <div class="ui-row ui-row--between">
      <p class="kern-body">
        {{ t('ip.tab.summary', { n: data.rights.length }, data.rights.length) }}
      </p>
      <UiButton :to="`/schutzrechte/${teamId}`" icon-right="arrow-forward">
        {{ t('ip.tab.open') }}
      </UiButton>
    </div>
    <UiEmptyState
      v-if="data.rights.length === 0"
      icon="gavel"
      :title="t('ip.team.empty.title')"
      :level="3"
    >
      <p>{{ t('ip.tab.empty') }}</p>
    </UiEmptyState>
    <template v-else>
      <IpRightsTable
        :rights="data.rights"
        :caption="t('ip.team.caption', { team: data.team.name })"
      />
      <section class="ui-stack" aria-labelledby="ip-tab-upcoming">
        <h3 id="ip-tab-upcoming" class="kern-title kern-title--small">
          {{ t('ip.team.upcoming') }}
        </h3>
        <IpUpcomingList
          v-if="data.deadlines.length"
          :deadlines="data.deadlines"
          :label="t('ip.team.upcoming')"
        />
        <p v-else class="kern-body ui-muted">{{ t('ip.team.noUpcoming') }}</p>
      </section>
    </template>
  </div>
</template>
