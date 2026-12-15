<script setup lang="ts">
import type { AuditEntryDto, AuditPageDto } from '#layers/admin/shared/schemas'
import { AUDIT_PAGE_SIZE } from '#layers/admin/shared/schemas'
import type { Role } from '#layers/core/shared/policy'
import { ROLES } from '#layers/core/shared/policy'

definePageMeta({ module: 'admin', access: 'admin.audit.read' })

const { t, te } = useI18n()
const format = useFormat()
const roleLabel = useRoleLabel()
useHead({ title: () => t('admin.audit.title') })

const page = ref(1)
const { data, status } = await useFetch<AuditPageDto>('/api/admin/audit', {
  query: { page },
  default: () => ({ items: [], total: 0, page: 1, pageSize: AUDIT_PAGE_SIZE }),
})

/** Action codes are translated by the module that writes them (`audit.actions.<code>`). */
function actionLabel(code: string): string {
  const key = `audit.actions.${code}`
  return te(key) ? t(key) : code
}

const isRole = (value: unknown): value is Role => (ROLES as readonly unknown[]).includes(value)

/** Readable summary of the (id/code only) metadata of an entry. */
function details(entry: AuditEntryDto): string {
  const meta = entry.meta
  const parts: string[] = []
  if (isRole(meta.from) && isRole(meta.to))
    parts.push(`${roleLabel(meta.from)} → ${roleLabel(meta.to)}`)
  else if (isRole(meta.role)) parts.push(roleLabel(meta.role))
  if (entry.teamName) parts.push(entry.teamName)
  const moduleId =
    entry.entityType === 'module'
      ? entry.entityId
      : typeof meta.module === 'string'
        ? meta.module
        : null
  if (moduleId) {
    const key = `${moduleId}.module.name`
    parts.push(te(key) ? t(key) : moduleId)
  }
  if (typeof meta.teams === 'number') parts.push(t('admin.audit.teamCount', meta.teams))
  if (Array.isArray(meta.changed)) {
    for (const field of meta.changed) {
      const key = `admin.audit.changedFields.${String(field)}`
      parts.push(te(key) ? t(key) : String(field))
    }
  }
  return parts.join(', ')
}
</script>

<template>
  <UiPageHeader :title="t('admin.audit.title')" :lead="t('admin.audit.lead')" />

  <UiLoader v-if="status === 'pending' && !data.items.length" />
  <UiEmptyState v-else-if="!data.total" icon="history" :title="t('admin.audit.empty.title')">
    <p>{{ t('admin.audit.empty.text') }}</p>
  </UiEmptyState>
  <template v-else>
    <div class="ui-table-wrap">
      <table class="kern-table admin-table">
        <caption class="kern-sr-only">
          {{
            t('admin.audit.caption')
          }}
        </caption>
        <thead class="kern-table__head">
          <tr class="kern-table__row">
            <th scope="col" class="kern-table__header">{{ t('admin.audit.columns.time') }}</th>
            <th scope="col" class="kern-table__header">{{ t('admin.audit.columns.actor') }}</th>
            <th scope="col" class="kern-table__header">{{ t('admin.audit.columns.action') }}</th>
            <th scope="col" class="kern-table__header">{{ t('admin.audit.columns.details') }}</th>
          </tr>
        </thead>
        <tbody class="kern-table__body">
          <tr v-for="entry in data.items" :key="entry.id" class="kern-table__row">
            <td class="kern-table__cell ui-nowrap">{{ format.dateTime(entry.createdAt) }}</td>
            <td class="kern-table__cell">
              <span v-if="entry.actorName">{{ entry.actorName }}</span>
              <span v-else class="ui-muted">{{ t('admin.audit.unknownActor') }}</span>
            </td>
            <td class="kern-table__cell">{{ actionLabel(entry.action) }}</td>
            <td class="kern-table__cell">{{ details(entry) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <UiPagination v-model:page="page" :page-size="data.pageSize" :total="data.total" />
  </template>
</template>
