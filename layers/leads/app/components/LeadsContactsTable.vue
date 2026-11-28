<script setup lang="ts">
import type { LeadsContactSummaryDto } from '#layers/leads/shared/schemas'

/** Contacts as a table: name (link), organization, kind, stage, next step, last activity. */
defineProps<{
  contacts: LeadsContactSummaryDto[]
  caption: string
}>()

const { t } = useI18n()
const format = useFormat()
const today = format.today()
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
          <th scope="col" class="kern-table__header">{{ t('leads.list.columns.name') }}</th>
          <th scope="col" class="kern-table__header">{{ t('leads.list.columns.company') }}</th>
          <th scope="col" class="kern-table__header">{{ t('leads.list.columns.kind') }}</th>
          <th scope="col" class="kern-table__header">{{ t('leads.list.columns.stage') }}</th>
          <th scope="col" class="kern-table__header">{{ t('leads.list.columns.nextStep') }}</th>
          <th scope="col" class="kern-table__header">
            {{ t('leads.list.columns.lastActivity') }}
          </th>
        </tr>
      </thead>
      <tbody class="kern-table__body">
        <tr v-for="contact in contacts" :key="contact.id" class="kern-table__row">
          <th scope="row" class="kern-table__cell">
            <NuxtLink
              :to="`/kontakte/${contact.teamId}/${contact.id}`"
              class="kern-link kern-link--no-visited-state"
            >
              {{ contact.name }}
            </NuxtLink>
          </th>
          <td class="kern-table__cell">
            {{ contact.company || t('leads.list.none') }}
            <span v-if="contact.role" class="kern-body--small ui-muted leads-block">
              {{ contact.role }}
            </span>
          </td>
          <td class="kern-table__cell">{{ t(`leads.kinds.${contact.kind}`) }}</td>
          <td class="kern-table__cell">
            {{ contact.stageName ?? t('leads.list.noStage') }}
          </td>
          <td class="kern-table__cell">
            <template v-if="contact.nextStep || contact.nextStepOn">
              {{ contact.nextStep }}
              <span v-if="contact.nextStepOn" class="leads-block">
                <UiBadge v-if="contact.nextStepOn < today" variant="warning">
                  {{ t('leads.list.overdue', { date: format.day(contact.nextStepOn) }) }}
                </UiBadge>
                <span v-else class="kern-body--small ui-muted">
                  {{ t('leads.list.due', { date: format.day(contact.nextStepOn) }) }}
                </span>
              </span>
            </template>
            <span v-else class="ui-muted">{{ t('leads.list.none') }}</span>
          </td>
          <td class="kern-table__cell ui-nowrap">
            {{ contact.lastActivityOn ? format.day(contact.lastActivityOn) : t('leads.list.none') }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
