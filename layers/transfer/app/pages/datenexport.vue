<script setup lang="ts">
import type { ExportableTeamDto, PackageSummaryDto } from '#layers/transfer/shared/schemas'

definePageMeta({ module: 'transfer', access: 'transfer.team_export.run' })

const { t } = useI18n()
const { isAdvisoryTeam } = usePermissions()
const toast = useToast()
useHead({ title: () => t('transfer.export.title') })

const { data: teams } = await useFetch<ExportableTeamDto[]>('/api/transfer/teams', {
  default: () => [],
})
const teamId = ref<string>(teams.value.length === 1 ? teams.value[0]!.id : '')
const selected = computed(() => teams.value.find((team) => team.id === teamId.value) ?? null)
const teamOptions = computed(() =>
  teams.value.map((team) => ({ value: team.id, label: team.name })),
)

const { data: summary, status } = await useFetch<PackageSummaryDto | null>(
  () => `/api/transfer/teams/${teamId.value}`,
  { default: () => null, immediate: Boolean(teamId.value), watch: [teamId] },
)
const contents = computed(() =>
  [1, 2, 3, 4, 5].map((index) => t(`transfer.export.contents.items.${index}`)),
)

function started() {
  if (selected.value) toast.success(t('transfer.export.started', { team: selected.value.name }))
}
</script>

<template>
  <UiPageHeader
    :title="t('transfer.export.title')"
    :lead="isAdvisoryTeam ? t('transfer.export.leadAdvisory') : t('transfer.export.leadFounder')"
  />

  <UiEmptyState v-if="!teams.length" icon="folder-zip" :title="t('transfer.export.empty.title')">
    <p>{{ t('transfer.export.empty.text') }}</p>
  </UiEmptyState>

  <div v-else class="ui-grid ui-grid--2">
    <UiCard :title="selected?.name ?? t('transfer.export.team')">
      <div class="ui-stack">
        <UiSelect
          v-if="teams.length > 1"
          v-model="teamId"
          :label="t('transfer.export.team')"
          :options="teamOptions"
          :placeholder="t('transfer.subjectAccess.choose')"
          required
        />
        <UiLoader v-if="status === 'pending'" />
        <TransferSummaryTable
          v-else-if="summary && selected"
          :summary="summary"
          :caption="t('transfer.subjectAccess.preview.title', { name: selected.name })"
        />
        <div v-if="selected" class="ui-row">
          <a
            class="kern-btn kern-btn--primary"
            :href="`/api/transfer/teams/${selected.id}/package`"
            :aria-label="t('transfer.export.downloadTeam', { team: selected.name })"
            download
            @click="started"
          >
            <UiIcon name="download" />
            <span class="kern-label">{{ t('transfer.export.download') }}</span>
          </a>
        </div>
      </div>
    </UiCard>

    <UiCard :title="t('transfer.export.contents.title')">
      <div class="ui-stack ui-stack--sm">
        <ul class="kern-list">
          <li v-for="item in contents" :key="item">{{ item }}</li>
        </ul>
        <p class="kern-body ui-muted">{{ t('transfer.export.contents.notIncluded') }}</p>
      </div>
    </UiCard>
  </div>
</template>
