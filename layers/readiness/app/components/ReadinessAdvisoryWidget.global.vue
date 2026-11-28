<script setup lang="ts">
import type { TeamStatusDto } from '#layers/readiness/shared/types'

/** Start page card for the advisory team: where an external assessment is due. */
const { t } = useI18n()
const { data: statuses } = await useFetch<TeamStatusDto[]>('/api/readiness/teams', {
  default: () => [],
})

const waiting = computed(() =>
  statuses.value.filter(
    (status) =>
      status.roundStatus === 'open' &&
      status.selfStatus === 'submitted' &&
      status.externalStatus !== 'submitted',
  ),
)
const deviating = computed(() => statuses.value.filter((status) => status.majorDeviations > 0))
</script>

<template>
  <UiCard :title="t('readiness.widget.advisory.title')">
    <div class="ui-stack ui-stack--sm">
      <h3 class="kern-label">{{ t('readiness.widget.advisory.waiting') }}</h3>
      <ul v-if="waiting.length" class="ui-plain-list ui-stack ui-stack--sm">
        <li v-for="status in waiting" :key="status.teamId">
          <NuxtLink
            :to="`/reifegrad/${status.teamId}`"
            class="kern-link kern-link--no-visited-state"
          >
            {{ status.teamName }}
          </NuxtLink>
          <span class="kern-body kern-body--small ui-muted"> · {{ status.roundTitle }}</span>
        </li>
      </ul>
      <p v-else class="kern-body kern-body--small ui-muted">
        {{ t('readiness.widget.advisory.nothingWaiting') }}
      </p>
    </div>
    <div v-if="deviating.length" class="ui-stack ui-stack--sm">
      <h3 class="kern-label">{{ t('readiness.widget.advisory.deviating') }}</h3>
      <ul class="ui-plain-list ui-stack ui-stack--sm">
        <li v-for="status in deviating" :key="status.teamId">
          <NuxtLink
            :to="`/reifegrad/${status.teamId}`"
            class="kern-link kern-link--no-visited-state"
          >
            {{ status.teamName }}
          </NuxtLink>
          <span class="kern-body kern-body--small ui-muted">
            ·
            {{
              t('readiness.overview.major', { n: status.majorDeviations }, status.majorDeviations)
            }}
          </span>
        </li>
      </ul>
    </div>
    <template #footer>
      <UiButton to="/reifegrad" variant="secondary" icon-right="arrow-forward">
        {{ t('readiness.widget.advisory.all') }}
      </UiButton>
    </template>
  </UiCard>
</template>
