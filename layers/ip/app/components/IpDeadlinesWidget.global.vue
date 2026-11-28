<script setup lang="ts">
import type { IpUpcomingDeadlineDto } from '#layers/ip/shared/schemas'

/** Start page card: the next deadlines of industrial property rights. */
const { t } = useI18n()
const { isAdvisoryTeam } = usePermissions()
const { data: deadlines } = await useFetch<IpUpcomingDeadlineDto[]>('/api/ip/deadlines', {
  query: { days: 90, limit: 5 },
  default: () => [],
})
</script>

<template>
  <UiCard :title="t('ip.widget.title')">
    <IpUpcomingList
      v-if="deadlines.length"
      :deadlines="deadlines"
      :label="t('ip.widget.title')"
      :show-team="isAdvisoryTeam"
    />
    <p v-else class="kern-body ui-muted">{{ t('ip.widget.empty') }}</p>
    <template #footer>
      <NuxtLink to="/schutzrechte" class="kern-link">{{ t('ip.widget.all') }}</NuxtLink>
    </template>
  </UiCard>
</template>
