<script setup lang="ts">
import type { ModuleStateDto } from '#layers/admin/shared/schemas'

definePageMeta({ module: 'admin', access: 'admin.module.manage' })

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { refresh: refreshSession } = useSession()
useHead({ title: () => t('admin.modules.title') })

const { data: modules, refresh } = await useFetch<ModuleStateDto[]>('/api/admin/modules', {
  default: () => [],
})
const busy = ref<string | null>(null)
// Bumped to reset a checkbox when the server rejected the change.
const renderVersion = ref(0)

async function toggle(mod: ModuleStateDto, enabled: boolean) {
  busy.value = mod.id
  try {
    await $fetch(`/api/admin/modules/${mod.id}`, { method: 'PUT', body: { enabled } })
    const name = t(mod.nameKey)
    toast.success(
      enabled ? t('admin.modules.enabled', { name }) : t('admin.modules.disabled', { name }),
    )
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    // The navigation is built from the session's enabled modules.
    await Promise.all([refresh(), refreshSession()])
    renderVersion.value++
    busy.value = null
  }
}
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
        <UiBadge v-if="mod.status === 'planned'" variant="info">
          {{
            mod.plannedSession
              ? t('admin.modules.plannedSession', { session: mod.plannedSession })
              : t('admin.modules.planned')
          }}
        </UiBadge>
      </div>
    </li>
  </ul>
</template>
