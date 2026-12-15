<script setup lang="ts">
import type { LinkDto } from '#layers/core/shared/links'

/**
 * Links to files of a team (N1), e.g. the shared folder in the Nextcloud.
 * Shown on the team page of the advisory team and on the founders' start page.
 */
const props = defineProps<{ teamId: string; teamName: string }>()

const { t } = useI18n()
const { can } = usePermissions()

const { data: links, refresh } = await useFetch<LinkDto[]>(
  () => `/api/teams/${props.teamId}/links`,
  { key: `team-links:${props.teamId}`, default: () => [] },
)
const canAdd = computed(() => can('core.team.manage', { teamId: props.teamId }))
</script>

<template>
  <div class="ui-stack ui-stack--sm">
    <p v-if="!links.length" class="kern-body ui-muted">
      {{ canAdd ? t('core.links.team.emptyAdvisory') : t('core.links.team.emptyFounder') }}
    </p>
    <CoreLinks
      :links="links"
      :endpoint="`/api/teams/${teamId}/links`"
      :context="teamName"
      :can-add="canAdd"
      @changed="refresh"
    />
  </div>
</template>
