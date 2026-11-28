<script setup lang="ts">
import type { TeamDetailDto } from '#layers/core/shared/schemas'

/** Team detail tab: description, key facts and members. */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const format = useFormat()
// Same URL as the page: Nuxt shares the request and keeps both in sync.
const { data: team } = await useFetch<TeamDetailDto>(() => `/api/teams/${props.teamId}`)
</script>

<template>
  <div v-if="team" class="ui-grid ui-grid--2">
    <div class="ui-stack ui-stack--lg">
      <UiCard :title="t('crm.team.overview.about')" :level="2">
        <p v-if="team.description" class="kern-body crm-prewrap">{{ team.description }}</p>
        <p v-else class="kern-body ui-muted">{{ t('crm.team.overview.noDescription') }}</p>
      </UiCard>
      <UiCard :title="t('crm.team.overview.facts')" :level="2">
        <dl class="kern-description-list">
          <div class="kern-description-list-item">
            <dt class="kern-description-list-item__key">{{ t('crm.teams.fields.phase') }}</dt>
            <dd class="kern-description-list-item__value">
              {{ team.phaseName ?? t('crm.teams.fields.noPhase') }}
            </dd>
          </div>
          <div class="kern-description-list-item">
            <dt class="kern-description-list-item__key">{{ t('crm.teams.fields.university') }}</dt>
            <dd class="kern-description-list-item__value">
              {{ team.universityName ?? t('crm.teams.fields.noUniversity') }}
            </dd>
          </div>
          <div class="kern-description-list-item">
            <dt class="kern-description-list-item__key">{{ t('crm.teams.fields.leadAdvisor') }}</dt>
            <dd class="kern-description-list-item__value">
              {{ team.leadAdvisorName ?? t('crm.teams.fields.noAdvisor') }}
            </dd>
          </div>
          <div v-if="team.foundedOn" class="kern-description-list-item">
            <dt class="kern-description-list-item__key">{{ t('crm.teams.fields.foundedOn') }}</dt>
            <dd class="kern-description-list-item__value">{{ format.day(team.foundedOn) }}</dd>
          </div>
          <div class="kern-description-list-item">
            <dt class="kern-description-list-item__key">{{ t('crm.team.overview.createdAt') }}</dt>
            <dd class="kern-description-list-item__value">{{ format.date(team.createdAt) }}</dd>
          </div>
        </dl>
      </UiCard>
    </div>

    <UiCard :title="t('crm.team.overview.members')" :level="2">
      <ul v-if="team.members.length" class="ui-plain-list ui-stack ui-stack--sm ui-divided">
        <li v-for="member in team.members" :key="member.userId">
          <p class="kern-body">
            <strong>{{ member.name }}</strong>
            <template v-if="member.position"> · {{ member.position }}</template>
          </p>
          <p class="kern-body kern-body--small">
            <a :href="`mailto:${member.email}`" class="kern-link kern-link--no-visited-state">{{
              member.email
            }}</a>
          </p>
        </li>
      </ul>
      <UiEmptyState v-else icon="group" :title="t('crm.team.overview.noMembers.title')" :level="3">
        <p>{{ t('crm.team.overview.noMembers.text') }}</p>
      </UiEmptyState>
    </UiCard>
  </div>
</template>
