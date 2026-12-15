<script setup lang="ts">
import type { TeamDetailDto } from '#layers/core/shared/schemas'

/** Team detail tab: description, key facts and members. */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { can } = usePermissions()
// Same URL as the page: Nuxt shares the request and keeps both in sync.
const { data: team, refresh } = await useFetch<TeamDetailDto>(() => `/api/teams/${props.teamId}`)

// The advisory team adds founders afterwards, changes their role in the team
// or takes them out; the server checks the right again.
const canManage = computed(() => can('core.team.manage', { teamId: props.teamId }))
const canManageModules = computed(() => can('core.teamModule.manage', { teamId: props.teamId }))
type Member = TeamDetailDto['members'][number]
const memberDialogOpen = ref(false)
const editing = ref<Member | null>(null)
const busyMember = ref<string | null>(null)

function addMember() {
  editing.value = null
  memberDialogOpen.value = true
}

function editMember(member: Member) {
  editing.value = member
  memberDialogOpen.value = true
}

async function removeMember(member: Member) {
  if (!team.value) return
  const question = t('crm.team.members.confirmRemove', { name: member.name, team: team.value.name })
  if (!window.confirm(question)) return
  busyMember.value = member.userId
  try {
    await $fetch(`/api/crm/teams/${props.teamId}/members/${member.userId}`, { method: 'DELETE' })
    toast.success(t('crm.team.members.removed', { name: member.name }))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    busyMember.value = null
    await refresh()
  }
}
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

    <div class="ui-stack ui-stack--lg">
      <UiCard :title="t('crm.team.overview.members')" :level="2">
        <template v-if="canManage" #header>
          <UiButton variant="secondary" size="small" icon="person-add" @click="addMember">
            {{ t('crm.team.members.add') }}
          </UiButton>
        </template>
        <ul v-if="team.members.length" class="ui-plain-list ui-stack ui-stack--sm ui-divided">
          <li v-for="member in team.members" :key="member.userId" class="ui-stack ui-stack--sm">
            <div>
              <p class="kern-body">
                <strong>{{ member.name }}</strong>
                <template v-if="member.position"> · {{ member.position }}</template>
              </p>
              <p class="kern-body kern-body--small">
                <a :href="`mailto:${member.email}`" class="kern-link kern-link--no-visited-state">{{
                  member.email
                }}</a>
              </p>
            </div>
            <div v-if="canManage" class="ui-row">
              <UiButton
                variant="secondary"
                size="small"
                icon="edit"
                :disabled="busyMember === member.userId"
                :aria-label="`${t('crm.team.members.editPosition')}: ${member.name}`"
                @click="editMember(member)"
              >
                {{ t('crm.team.members.editPosition') }}
              </UiButton>
              <UiButton
                variant="secondary"
                size="small"
                icon="remove"
                :loading="busyMember === member.userId"
                :aria-label="`${t('crm.team.members.remove')}: ${member.name}`"
                @click="removeMember(member)"
              >
                {{ t('crm.team.members.remove') }}
              </UiButton>
            </div>
          </li>
        </ul>
        <UiEmptyState
          v-else
          icon="group"
          :title="t('crm.team.overview.noMembers.title')"
          :level="3"
        >
          <p>{{ t('crm.team.overview.noMembers.text') }}</p>
        </UiEmptyState>
      </UiCard>
      <UiCard :title="t('crm.team.overview.links')" :level="2">
        <CoreTeamLinks :team-id="team.id" :team-name="team.name" />
      </UiCard>
      <!-- Modules per team (M15): what the founders see besides the base. -->
      <CoreTeamModules v-if="canManageModules" :team-id="team.id" :team-name="team.name" />
    </div>

    <CrmTeamMemberDialog
      v-if="canManage"
      v-model:open="memberDialogOpen"
      :team-id="team.id"
      :member="editing"
      @saved="refresh()"
    />
  </div>
</template>
