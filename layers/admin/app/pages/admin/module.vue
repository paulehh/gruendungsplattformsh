<script setup lang="ts">
import type { ModuleStateDto } from '#layers/admin/shared/schemas'
import type { TeamSummaryDto } from '#layers/core/shared/schemas'

definePageMeta({ module: 'admin', access: 'admin.module.manage' })

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { refresh: refreshSession } = useSession()
useHead({ title: () => t('admin.modules.title') })

const { data: modules, refresh } = await useFetch<ModuleStateDto[]>('/api/admin/modules', {
  default: () => [],
})
// Modules per team (M15) apply to teams that are not archived.
const { data: allTeams } = await useFetch<TeamSummaryDto[]>('/api/teams', { default: () => [] })
const teams = computed(() => allTeams.value.filter((team) => team.status !== 'archived'))

const busy = ref<string | null>(null)
// Bumped to reset a checkbox when the server rejected the change.
const renderVersion = ref(0)

async function run(key: string, action: () => Promise<string>) {
  busy.value = key
  try {
    toast.success(await action())
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    // The navigation is built from the session's enabled modules.
    await Promise.all([refresh(), refreshSession()])
    renderVersion.value++
    busy.value = null
  }
}

function toggle(mod: ModuleStateDto, enabled: boolean) {
  return run(mod.id, async () => {
    await $fetch(`/api/admin/modules/${mod.id}`, { method: 'PUT', body: { enabled } })
    const name = t(mod.nameKey)
    return enabled ? t('admin.modules.enabled', { name }) : t('admin.modules.disabled', { name })
  })
}

function toggleTeam(mod: ModuleStateDto, team: TeamSummaryDto, enabled: boolean) {
  return run(`${mod.id}:${team.id}`, async () => {
    await $fetch(`/api/teams/${team.id}/modules/${mod.id}`, { method: 'PUT', body: { enabled } })
    const values = { name: t(mod.nameKey), team: team.name }
    return enabled ? t('core.teamModules.enabled', values) : t('core.teamModules.disabled', values)
  })
}

function toggleAllTeams(mod: ModuleStateDto, enabled: boolean) {
  return run(mod.id, async () => {
    await $fetch(`/api/admin/modules/${mod.id}/teams`, { method: 'PUT', body: { enabled } })
    const name = t(mod.nameKey)
    return enabled
      ? t('admin.modules.teams.allEnabled', { name })
      : t('admin.modules.teams.allDisabled', { name })
  })
}

const countOn = (mod: ModuleStateDto) =>
  teams.value.filter((team) => mod.teamIds.includes(team.id)).length
</script>

<template>
  <UiPageHeader :title="t('admin.modules.title')" :lead="t('admin.modules.lead')" />

  <ul class="ui-plain-list admin-modules" :aria-label="t('admin.modules.listLabel')">
    <li v-for="mod in modules" :key="mod.id" class="admin-module">
      <div class="admin-module__main">
        <UiCheckbox
          :key="`${mod.id}-${renderVersion}`"
          :model-value="mod.enabled"
          :label="t(mod.nameKey)"
          :hint="
            mod.toggleable
              ? t(mod.descriptionKey)
              : `${t(mod.descriptionKey)} – ${t('admin.modules.fixedHint')}`
          "
          :disabled="!mod.toggleable || busy === mod.id"
          @update:model-value="toggle(mod, $event)"
        />
      </div>
      <div class="admin-module__badges">
        <UiBadge v-if="!mod.toggleable" variant="neutral">{{ t('admin.modules.fixed') }}</UiBadge>
        <UiBadge v-if="mod.teamToggleable" variant="neutral">{{
          t('admin.modules.teams.badge')
        }}</UiBadge>
        <UiBadge v-if="mod.status === 'planned'" variant="info">
          {{
            mod.plannedSession
              ? t('admin.modules.plannedSession', { session: mod.plannedSession })
              : t('admin.modules.planned')
          }}
        </UiBadge>
      </div>

      <!-- Modules per team (M15): next to the organization's switch, one per team. -->
      <details v-if="mod.teamToggleable && mod.enabled" class="kern-details admin-module__teams">
        <summary class="kern-details__header">
          <span class="kern-title">
            {{
              t('admin.modules.teams.summary', {
                name: t(mod.nameKey),
                count: countOn(mod),
                total: teams.length,
              })
            }}
          </span>
        </summary>
        <div class="kern-details__body ui-stack">
          <p class="kern-body">{{ t('admin.modules.teams.hint') }}</p>
          <p v-if="teams.length === 0" class="kern-body ui-muted">
            {{ t('admin.modules.teams.empty') }}
          </p>
          <template v-else>
            <div class="ui-row">
              <UiButton
                variant="secondary"
                size="small"
                :disabled="busy === mod.id || countOn(mod) === teams.length"
                :aria-label="`${t('admin.modules.teams.enableAll')}: ${t(mod.nameKey)}`"
                @click="toggleAllTeams(mod, true)"
              >
                {{ t('admin.modules.teams.enableAll') }}
              </UiButton>
              <UiButton
                variant="secondary"
                size="small"
                :disabled="busy === mod.id || countOn(mod) === 0"
                :aria-label="`${t('admin.modules.teams.disableAll')}: ${t(mod.nameKey)}`"
                @click="toggleAllTeams(mod, false)"
              >
                {{ t('admin.modules.teams.disableAll') }}
              </UiButton>
            </div>
            <fieldset class="kern-fieldset">
              <legend class="kern-sr-only">
                {{ t('admin.modules.teams.legend', { name: t(mod.nameKey) }) }}
              </legend>
              <div class="ui-stack ui-stack--sm">
                <UiCheckbox
                  v-for="team in teams"
                  :key="`${mod.id}-${team.id}-${renderVersion}`"
                  :model-value="mod.teamIds.includes(team.id)"
                  :label="team.name"
                  :sr-suffix="t(mod.nameKey)"
                  :disabled="busy === mod.id || busy === `${mod.id}:${team.id}`"
                  @update:model-value="toggleTeam(mod, team, $event)"
                />
              </div>
            </fieldset>
          </template>
        </div>
      </details>
    </li>
  </ul>
</template>
