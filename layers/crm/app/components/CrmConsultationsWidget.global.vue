<script setup lang="ts">
import type { ConsultationDto } from '#layers/crm/shared/schemas'

/** Start page card for the advisory team: consultation requests that need attention. */
const { t } = useI18n()
const format = useFormat()
const { reasonLabel, consultationVariant } = useCrmFormat()

const { data: requests } = await useFetch<ConsultationDto[]>('/api/crm/consultations', {
  query: { pending: 'true' },
  default: () => [],
})
const next = computed(() => requests.value.slice(0, 5))
</script>

<template>
  <UiCard :title="t('crm.consultations.widget.title')">
    <ul v-if="next.length" class="ui-plain-list ui-stack ui-stack--sm ui-divided">
      <li v-for="request in next" :key="request.id">
        <p class="kern-body">
          <NuxtLink :to="`/teams/${request.teamId}`" class="kern-link kern-link--no-visited-state">
            {{ request.teamName }}
          </NuxtLink>
          – {{ reasonLabel(request.reason) }}
        </p>
        <div class="ui-row">
          <UiBadge :variant="consultationVariant(request.status)">
            {{ t(`crm.consultations.status.${request.status}`) }}
          </UiBadge>
          <span class="kern-body kern-body--small ui-muted">
            {{ t('crm.consultations.requestedAt', { date: format.date(request.createdAt) }) }}
          </span>
        </div>
      </li>
    </ul>
    <p v-else class="kern-body ui-muted">{{ t('crm.consultations.widget.empty') }}</p>
    <template #footer>
      <UiButton variant="secondary" to="/anfragen" icon-right="arrow-forward">
        {{ t('crm.consultations.widget.all') }}
      </UiButton>
    </template>
  </UiCard>
</template>
