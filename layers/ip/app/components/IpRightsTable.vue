<script setup lang="ts">
import type { IpRightSummaryDto } from '#layers/ip/shared/schemas'

/** Rights as a table; the title links to the detail page. */
defineProps<{
  rights: ReadonlyArray<IpRightSummaryDto>
  caption: string
  /** Show the team column (lists across teams). */
  showTeam?: boolean
}>()

const { t } = useI18n()
const format = useFormat()
const { relative, state, statusVariant } = useIpFormat()
</script>

<template>
  <div class="ui-table-wrap">
    <table class="kern-table">
      <caption class="kern-sr-only">
        {{
          caption
        }}
      </caption>
      <thead class="kern-table__head">
        <tr class="kern-table__row">
          <th scope="col" class="kern-table__header">{{ t('ip.columns.title') }}</th>
          <th v-if="showTeam" scope="col" class="kern-table__header">
            {{ t('ip.columns.team') }}
          </th>
          <th scope="col" class="kern-table__header">{{ t('ip.columns.kind') }}</th>
          <th scope="col" class="kern-table__header">{{ t('ip.columns.status') }}</th>
          <th scope="col" class="kern-table__header">{{ t('ip.columns.applicationNumber') }}</th>
          <th scope="col" class="kern-table__header">{{ t('ip.columns.nextDeadline') }}</th>
          <th scope="col" class="kern-table__header kern-table__header--numeric">
            {{ t('ip.columns.documents') }}
          </th>
        </tr>
      </thead>
      <tbody class="kern-table__body">
        <tr v-for="right in rights" :key="right.id" class="kern-table__row">
          <th scope="row" class="kern-table__cell">
            <NuxtLink
              :to="`/schutzrechte/${right.teamId}/${right.id}`"
              class="kern-link kern-link--no-visited-state"
            >
              {{ right.title }}
            </NuxtLink>
          </th>
          <td v-if="showTeam" class="kern-table__cell">{{ right.teamName }}</td>
          <td class="kern-table__cell">{{ t(`ip.kinds.${right.kind}`) }}</td>
          <td class="kern-table__cell">
            <UiBadge :variant="statusVariant(right.status)">
              {{ t(`ip.statuses.${right.status}`) }}
            </UiBadge>
          </td>
          <td class="kern-table__cell">{{ right.applicationNumber || '–' }}</td>
          <td class="kern-table__cell">
            <template v-if="right.nextDeadline">
              <span class="ui-nowrap">{{ format.day(right.nextDeadline.dueDate) }}</span>
              {{ right.nextDeadline.title }}
              <span class="ip-deadline-meta">
                <UiBadge :variant="state({ ...right.nextDeadline, done: false }).variant">
                  {{ state({ ...right.nextDeadline, done: false }).label }}
                </UiBadge>
                <span class="kern-body--small ui-muted">{{
                  relative(right.nextDeadline.dueDate)
                }}</span>
              </span>
            </template>
            <span v-else class="ui-muted">{{ t('ip.noDeadline') }}</span>
          </td>
          <td class="kern-table__cell kern-table__cell--numeric">{{ right.documentCount }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
