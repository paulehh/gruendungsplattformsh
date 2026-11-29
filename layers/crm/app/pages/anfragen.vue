<script setup lang="ts">
import type { ConsultationDto, ConsultationStatus } from '#layers/crm/shared/schemas'
import { CONSULTATION_STATUSES } from '#layers/crm/shared/schemas'

definePageMeta({ module: 'crm', access: 'crm.consultation.manage' })

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { reasonLabel, consultationVariant } = useCrmFormat()
useHead({ title: () => t('crm.consultations.title') })

/** `pending` (default), `all` or one status. */
const filter = ref('pending')
const query = computed(() => ({
  pending: filter.value === 'pending' ? 'true' : undefined,
  status: (CONSULTATION_STATUSES as readonly string[]).includes(filter.value)
    ? filter.value
    : undefined,
}))
const { data: requests, refresh } = await useFetch<ConsultationDto[]>('/api/crm/consultations', {
  query,
  default: () => [],
})

const statusOptions = CONSULTATION_STATUSES.map((value) => ({
  value,
  label: t(`crm.consultations.status.${value}`),
}))
const filterOptions = computed(() => [
  { value: 'pending', label: t('crm.consultations.filters.pending') },
  ...statusOptions,
  { value: 'all', label: t('crm.consultations.filters.all') },
])

// Export of the requests with the current filter (J1).
const exportOpen = ref(false)
const exportHref = computed(() => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query.value)) {
    if (value !== undefined) params.set(key, value)
  }
  return `/api/crm/consultations/export?${params}`
})
const filterLabel = computed(
  () => filterOptions.value.find((option) => option.value === filter.value)?.label ?? '',
)

async function setStatus(request: ConsultationDto, status: unknown) {
  try {
    await $fetch(`/api/crm/consultations/${request.id}`, {
      method: 'PATCH',
      body: { status: status as ConsultationStatus },
    })
    toast.success(t('crm.consultations.statusChanged'))
  } catch (error) {
    toast.error(apiError(error))
  }
  await refresh()
}
</script>

<template>
  <UiPageHeader :title="t('crm.consultations.title')" :lead="t('crm.consultations.lead')">
    <template #actions>
      <UiButton variant="secondary" icon="download" @click="exportOpen = true">
        {{ t('crm.listExport.button') }}
      </UiButton>
    </template>
  </UiPageHeader>

  <UiSelect
    v-model="filter"
    class="crm-filter-single"
    :label="t('crm.consultations.filter')"
    :options="filterOptions"
    required
  />

  <ul v-if="requests.length" class="ui-plain-list crm-requests">
    <li v-for="request in requests" :key="request.id" class="crm-request">
      <div class="crm-request__main">
        <h2 class="kern-title">
          <NuxtLink :to="`/teams/${request.teamId}`" class="kern-link kern-link--no-visited-state">
            {{ request.teamName }}
          </NuxtLink>
          – {{ reasonLabel(request.reason) }}
        </h2>
        <div class="ui-row">
          <UiBadge :variant="consultationVariant(request.status)">
            {{ t(`crm.consultations.status.${request.status}`) }}
          </UiBadge>
          <UiBadge :variant="request.source === 'assistant' ? 'info' : 'neutral'">
            {{ t(`crm.consultations.source.${request.source}`) }}
          </UiBadge>
        </div>
        <p class="kern-body crm-prewrap">{{ request.summary }}</p>
        <p class="kern-body kern-body--small ui-muted">
          {{
            request.requestedByName
              ? t('crm.consultations.requestedBy', {
                  name: request.requestedByName,
                  date: format.dateTime(request.createdAt),
                })
              : t('crm.consultations.requestedAt', { date: format.dateTime(request.createdAt) })
          }}
          <template v-if="request.resolvedAt">
            · {{ t('crm.consultations.resolvedAt', { date: format.dateTime(request.resolvedAt) }) }}
          </template>
        </p>
      </div>
      <UiSelect
        class="crm-request__status"
        :model-value="request.status"
        :label="t('crm.consultations.changeStatus', { team: request.teamName })"
        :options="statusOptions"
        hide-label
        required
        @update:model-value="setStatus(request, $event)"
      />
    </li>
  </ul>
  <UiEmptyState
    v-else
    icon="forum"
    :title="
      filter === 'pending'
        ? t('crm.consultations.empty.title')
        : t('crm.consultations.empty.allTitle')
    "
  >
    <p>{{ t('crm.consultations.empty.text') }}</p>
  </UiEmptyState>

  <UiExportDialog
    v-model:open="exportOpen"
    :title="t('crm.listExport.consultations.dialogTitle')"
    :hint="t('crm.listExport.consultations.hint', { filter: filterLabel })"
    :href="exportHref"
    :count="requests.length"
  />
</template>
