<script setup lang="ts">
import type { AdminPhaseDto } from '#layers/admin/shared/schemas'
import { MAX_PHASES } from '#layers/admin/shared/schemas'
import type { EditableColumn } from '#layers/ui/shared/kanban'

definePageMeta({ module: 'admin', access: 'admin.phase.manage' })

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()
useHead({ title: () => t('admin.phases.title') })

const { data: phases } = await useFetch<AdminPhaseDto[]>('/api/admin/phases', {
  default: () => [],
})

const rows = ref<EditableColumn[]>([])
function reset(list: AdminPhaseDto[]) {
  rows.value = list.map((phase) => ({ key: phase.id, id: phase.id, name: phase.name, error: null }))
}
reset(phases.value)

const teamCount = (row: EditableColumn) =>
  phases.value.find((phase) => phase.id === row.id)?.teamCount ?? 0
const editor = ref<{ validate: () => boolean } | null>(null)
const formError = ref<string | null>(null)
const saving = ref(false)

async function submit() {
  formError.value = null
  if (!rows.value.length) {
    formError.value = t('admin.phases.atLeastOne')
    return
  }
  if (!editor.value?.validate()) return
  saving.value = true
  try {
    phases.value = await $fetch<AdminPhaseDto[]>('/api/admin/phases', {
      method: 'PUT',
      body: { phases: rows.value.map((row) => ({ id: row.id, name: row.name })) },
    })
    reset(phases.value)
    toast.success(t('admin.phases.saved'))
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiPageHeader :title="t('admin.phases.title')" :lead="t('admin.phases.lead')" />

  <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <UiListEditor
      ref="editor"
      v-model="rows"
      :name-label="(position) => t('admin.phases.name', { position })"
      :fallback-name="(position) => t('admin.phases.unnamed', { position })"
      :add-label="t('admin.phases.add')"
      :max="MAX_PHASES"
      :row-hint="(row) => t('admin.phases.teams', { count: teamCount(row) }, teamCount(row))"
      :remove-blocked="(row) => (teamCount(row) ? t('admin.phases.inUse') : null)"
    />
    <div class="ui-row">
      <UiButton type="submit" icon="save" :loading="saving">{{ t('admin.phases.save') }}</UiButton>
      <UiButton variant="secondary" @click="reset(phases)">{{ t('ui.actions.reset') }}</UiButton>
    </div>
  </form>
</template>
