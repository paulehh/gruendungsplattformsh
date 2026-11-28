<script setup lang="ts">
import type { IpTeamDto } from '#layers/ip/shared/schemas'

definePageMeta({ module: 'ip', access: 'ip.right.read' })

const { t } = useI18n()
const route = useRoute()
const { can, isAdvisoryTeam } = usePermissions()
const teamId = computed(() => String(route.params.teamId))

const { data, error } = await useFetch<IpTeamDto>(() => `/api/ip/teams/${teamId.value}`)
if (error.value || !data.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: error.value?.statusMessage,
  })
}
useHead({ title: () => `${t('ip.title')} – ${data.value?.team.name ?? ''}` })

const canManage = computed(() => can('ip.right.manage', { teamId: teamId.value }))
const createOpen = ref(false)
</script>

<template>
  <template v-if="data">
    <UiPageHeader
      :title="`${t('ip.title')}: ${data.team.name}`"
      :lead="t('ip.team.lead', { team: data.team.name })"
      :back-to="isAdvisoryTeam ? '/schutzrechte' : undefined"
      :back-label="isAdvisoryTeam ? t('ip.team.back') : undefined"
    >
      <template v-if="canManage" #actions>
        <UiButton icon="add" @click="createOpen = true">{{ t('ip.team.create') }}</UiButton>
      </template>
    </UiPageHeader>

    <div class="ip-overview">
      <section class="ui-stack ip-overview__main" aria-labelledby="ip-team-rights">
        <h2 id="ip-team-rights" class="kern-sr-only">
          {{ t('ip.team.caption', { team: data.team.name }) }}
        </h2>
        <UiEmptyState
          v-if="data.rights.length === 0"
          icon="gavel"
          :title="t('ip.team.empty.title')"
          :level="3"
        >
          <p>{{ canManage ? t('ip.team.empty.text') : t('ip.team.empty.readonly') }}</p>
          <p v-if="canManage">{{ t('ip.team.empty.warning') }}</p>
          <template v-if="canManage" #actions>
            <UiButton icon="add" @click="createOpen = true">{{ t('ip.team.create') }}</UiButton>
          </template>
        </UiEmptyState>
        <IpRightsTable
          v-else
          :rights="data.rights"
          :caption="t('ip.team.caption', { team: data.team.name })"
        />
      </section>

      <UiCard :title="t('ip.team.upcoming')" class="ip-overview__aside">
        <IpUpcomingList
          v-if="data.deadlines.length"
          :deadlines="data.deadlines"
          :label="t('ip.team.upcoming')"
        />
        <p v-else class="kern-body ui-muted">{{ t('ip.team.noUpcoming') }}</p>
      </UiCard>
    </div>

    <IpCreateDialog v-if="canManage" v-model:open="createOpen" :team-id="teamId" />
  </template>
</template>
