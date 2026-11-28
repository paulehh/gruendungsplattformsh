<script setup lang="ts">
import type { LeadsTeamDto } from '#layers/leads/shared/schemas'
import { LEADS_CONTACT_KINDS } from '#layers/leads/shared/schemas'

/** Team detail tab: the team's contacts at a glance (read-only for the advisory team). */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const { data } = await useFetch<LeadsTeamDto>(() => `/api/leads/teams/${props.teamId}`)

const kinds = computed(() =>
  LEADS_CONTACT_KINDS.filter((kind) => data.value?.byKind[kind]).map(
    (kind) => `${t(`leads.kindsPlural.${kind}`)}: ${data.value!.byKind[kind]}`,
  ),
)
</script>

<template>
  <div v-if="data" class="ui-stack ui-stack--lg">
    <div class="ui-row ui-row--between">
      <p class="kern-body">
        {{ t('leads.team.summary', { count: data.contactCount }, data.contactCount) }}
        <template v-if="kinds.length"> ({{ kinds.join(', ') }})</template>
      </p>
      <UiButton :to="`/kontakte/${teamId}`" icon-right="arrow-forward">
        {{ t('leads.tab.open') }}
      </UiButton>
    </div>

    <UiEmptyState
      v-if="data.contactCount === 0"
      icon="contacts"
      :title="t('leads.list.empty.title')"
      :level="3"
    >
      <p>{{ t('leads.list.empty.readOnly') }}</p>
    </UiEmptyState>

    <template v-else>
      <section class="ui-stack" aria-labelledby="leads-tab-stages">
        <h3 id="leads-tab-stages" class="kern-title kern-title--small">
          {{ t('leads.tab.stages') }}
        </h3>
        <div v-if="data.stages.length" class="ui-table-wrap">
          <table class="kern-table kern-table--small">
            <caption class="kern-sr-only">
              {{
                t('leads.tab.stagesCaption')
              }}
            </caption>
            <thead class="kern-table__head">
              <tr class="kern-table__row">
                <th scope="col" class="kern-table__header">{{ t('leads.tab.stage') }}</th>
                <th scope="col" class="kern-table__header kern-table__header--numeric">
                  {{ t('leads.tab.contacts') }}
                </th>
              </tr>
            </thead>
            <tbody class="kern-table__body">
              <tr v-for="stage in data.stages" :key="stage.id" class="kern-table__row">
                <th scope="row" class="kern-table__cell">{{ stage.name }}</th>
                <td class="kern-table__cell kern-table__cell--numeric">
                  {{ stage.contactCount }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="kern-body ui-muted">{{ t('leads.tab.noStages') }}</p>
      </section>

      <section class="ui-stack" aria-labelledby="leads-tab-upcoming">
        <h3 id="leads-tab-upcoming" class="kern-title kern-title--small">
          {{ t('leads.tab.upcoming') }}
        </h3>
        <LeadsContactsTable
          v-if="data.upcoming.length"
          :contacts="data.upcoming"
          :caption="t('leads.tab.upcomingCaption', { team: data.team.name })"
        />
        <p v-else class="kern-body ui-muted">{{ t('leads.tab.noUpcoming') }}</p>
      </section>
    </template>
  </div>
</template>
