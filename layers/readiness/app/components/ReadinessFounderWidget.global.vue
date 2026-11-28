<script setup lang="ts">
import type { TeamStatusDto } from '#layers/readiness/shared/types'

/** Start page card for founders: where the venture stands and what to do next. */
const { t } = useI18n()
const format = useFormat()
const { data: statuses } = await useFetch<TeamStatusDto[]>('/api/readiness/teams', {
  default: () => [],
})

function hint(status: TeamStatusDto): string {
  if (!status.roundId || status.roundStatus === 'closed') {
    return status.roundId
      ? t('readiness.widget.founder.closed')
      : t('readiness.widget.founder.none')
  }
  if (status.selfStatus === 'submitted') return t('readiness.widget.founder.waiting')
  return status.selfStatus === 'draft'
    ? t('readiness.widget.founder.draft')
    : t('readiness.widget.founder.none')
}
</script>

<template>
  <UiCard :title="t('readiness.widget.founder.title')">
    <p v-if="statuses.length === 0" class="kern-body ui-muted">
      {{ t('readiness.overview.empty.team') }}
    </p>
    <ul v-else class="ui-plain-list ui-stack ui-divided">
      <li v-for="status in statuses" :key="status.teamId" class="ui-stack ui-stack--sm">
        <p class="kern-body">
          <strong>{{ status.teamName }}</strong>
          <template v-if="status.average !== null">
            · {{ t('readiness.widget.average', { value: format.decimal(status.average) }) }}
          </template>
        </p>
        <p class="kern-body kern-body--small ui-muted">{{ hint(status) }}</p>
        <div>
          <UiButton
            :to="`/reifegrad/${status.teamId}`"
            variant="secondary"
            icon-right="arrow-forward"
          >
            {{ t('readiness.widget.open')
            }}<span class="kern-sr-only">: {{ status.teamName }}</span>
          </UiButton>
        </div>
      </li>
    </ul>
  </UiCard>
</template>
