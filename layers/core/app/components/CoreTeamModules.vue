<script setup lang="ts">
import type { TeamModuleDto } from '#layers/core/shared/schemas'

/**
 * Team page (M15): which additional modules the team's founders see. The
 * advisory team always sees every module; switching is recorded.
 */
const props = defineProps<{ teamId: string; teamName: string }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

// Shared with the team page, which marks tabs the team does not see.
const { data: modules, refresh } = await useTeamModules(() => props.teamId)
const sorted = computed(() =>
  [...modules.value].sort((a, b) => t(a.nameKey).localeCompare(t(b.nameKey))),
)
const busy = ref<string | null>(null)
// Bumped to reset a checkbox when the server rejected the change.
const renderVersion = ref(0)

async function toggle(mod: TeamModuleDto, enabled: boolean) {
  busy.value = mod.id
  try {
    await $fetch(`/api/teams/${props.teamId}/modules/${mod.id}`, {
      method: 'PUT',
      body: { enabled },
    })
    const values = { name: t(mod.nameKey), team: props.teamName }
    toast.success(
      enabled ? t('core.teamModules.enabled', values) : t('core.teamModules.disabled', values),
    )
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    await refresh()
    renderVersion.value++
    busy.value = null
  }
}
</script>

<template>
  <UiCard :title="t('core.teamModules.title')" :level="2">
    <div class="ui-stack">
      <p class="kern-body">{{ t('core.teamModules.lead') }}</p>
      <p v-if="sorted.length === 0" class="kern-body ui-muted">{{ t('core.teamModules.none') }}</p>
      <fieldset v-else class="kern-fieldset">
        <legend class="kern-sr-only">{{ t('core.teamModules.legend', { team: teamName }) }}</legend>
        <div class="ui-stack ui-stack--sm">
          <UiCheckbox
            v-for="mod in sorted"
            :key="`${mod.id}-${renderVersion}`"
            :model-value="mod.enabled"
            :label="t(mod.nameKey)"
            :disabled="busy === mod.id"
            @update:model-value="toggle(mod, $event)"
          />
        </div>
      </fieldset>
    </div>
  </UiCard>
</template>
