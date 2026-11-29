<script setup lang="ts">
import type {
  BackupOverviewDto,
  BackupRunDto,
  BackupRunStatus,
} from '#layers/backup/shared/backups'

definePageMeta({ module: 'backup', access: 'backup.run.read' })

const { t } = useI18n()
const format = useFormat()
useHead({ title: () => t('backup.title') })

const { data } = await useFetch<BackupOverviewDto>('/api/backup/runs', {
  default: () => ({ state: 'none' as const, lastOk: null, runs: [] }),
})
const lastOkDate = computed(() =>
  data.value.lastOk ? format.dateTime(data.value.lastOk.startedAt) : null,
)
const alert = computed(() => {
  const state = data.value.state
  if (state === 'ok')
    return {
      variant: 'success' as const,
      title: t('backup.state.ok.title'),
      text: t('backup.state.ok.text', { date: lastOkDate.value }),
    }
  if (state === 'failed')
    return {
      variant: 'danger' as const,
      title: t('backup.state.failed.title'),
      text: lastOkDate.value
        ? t('backup.state.failed.text', { date: lastOkDate.value })
        : t('backup.state.failed.never'),
    }
  if (state === 'stale')
    return {
      variant: 'warning' as const,
      title: t('backup.state.stale.title'),
      text: lastOkDate.value
        ? t('backup.state.stale.text', { date: lastOkDate.value })
        : t('backup.state.staleNever'),
    }
  return null
})
// Encryption and retention as configured by the latest run.
const latest = computed(() => data.value.runs[0] ?? null)

const STATUS_VARIANT: Record<BackupRunStatus, 'success' | 'danger' | 'info'> = {
  ok: 'success',
  failed: 'danger',
  running: 'info',
}

function duration(run: BackupRunDto): string {
  if (!run.finishedAt) return t('backup.runs.none')
  const seconds = Math.max(
    1,
    Math.round((new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()) / 1000),
  )
  return seconds < 120
    ? t('backup.runs.seconds', { count: seconds })
    : t('backup.runs.minutes', { count: Math.round(seconds / 60) })
}
const size = (bytes: number | null) =>
  bytes === null ? t('backup.runs.none') : format.fileSize(bytes)
</script>

<template>
  <UiPageHeader :title="t('backup.title')" :lead="t('backup.lead')" />

  <UiEmptyState v-if="!data.runs.length" icon="backup" :title="t('backup.empty.title')">
    <p>{{ t('backup.empty.text') }}</p>
  </UiEmptyState>

  <div v-else class="ui-stack ui-stack--lg">
    <UiAlert v-if="alert" :variant="alert.variant" :title="alert.title">
      <p class="kern-body">{{ alert.text }}</p>
    </UiAlert>

    <UiCard :title="t('backup.about.title')">
      <ul class="kern-list kern-list--bullet">
        <li>{{ t('backup.about.schedule') }}</li>
        <li v-if="latest">
          {{
            t('backup.about.encryption', {
              value: latest.encrypted ? t('backup.encrypted') : t('backup.notEncrypted'),
            })
          }}
        </li>
        <li v-if="latest?.keepDays">{{ t('backup.about.keep', { days: latest.keepDays }) }}</li>
        <li>{{ t('backup.about.restore') }}</li>
      </ul>
    </UiCard>

    <section aria-labelledby="backup-runs">
      <h2 id="backup-runs" class="kern-heading-medium">{{ t('backup.runs.title') }}</h2>
      <div class="ui-table-wrap">
        <table class="kern-table">
          <caption class="kern-sr-only">
            {{
              t('backup.runs.caption')
            }}
          </caption>
          <thead class="kern-table__head">
            <tr class="kern-table__row">
              <th scope="col" class="kern-table__header">{{ t('backup.runs.startedAt') }}</th>
              <th scope="col" class="kern-table__header">{{ t('backup.runs.status') }}</th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('backup.runs.duration') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('backup.runs.database') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('backup.runs.files') }}
              </th>
              <th scope="col" class="kern-table__header">{{ t('backup.runs.encrypted') }}</th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr v-for="run in data.runs" :key="run.id" class="kern-table__row">
              <th scope="row" class="kern-table__cell ui-nowrap">
                {{ format.dateTime(run.startedAt) }}
              </th>
              <td class="kern-table__cell">
                <UiBadge :variant="STATUS_VARIANT[run.status]">
                  {{ t(`backup.status.${run.status}`) }}
                </UiBadge>
              </td>
              <td class="kern-table__cell kern-table__cell--numeric">{{ duration(run) }}</td>
              <td class="kern-table__cell kern-table__cell--numeric">
                {{ size(run.databaseBytes) }}
              </td>
              <td class="kern-table__cell kern-table__cell--numeric">{{ size(run.filesBytes) }}</td>
              <td class="kern-table__cell">
                {{ run.encrypted ? t('backup.encrypted') : t('backup.notEncrypted') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
