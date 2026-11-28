<script setup lang="ts">
import { DEFAULT_STAGE_KEYS } from '#layers/leads/shared/pipeline'
import type { LeadsStageDto } from '#layers/leads/shared/schemas'
import { LEADS_MAX_STAGES } from '#layers/leads/shared/schemas'
import type { EditableColumn } from '#layers/ui/shared/kanban'

/**
 * Edit the team's pipeline (`UiListEditor`): rename, reorder, add and remove
 * stages. A new pipeline starts with suggested stages.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ teamId: string; stages: LeadsStageDto[] }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()

const rows = ref<EditableColumn[]>([])
const editor = ref<{ validate: () => boolean } | null>(null)
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  rows.value = props.stages.length
    ? props.stages.map((stage) => ({ key: stage.id, id: stage.id, name: stage.name, error: null }))
    : DEFAULT_STAGE_KEYS.map((key) => ({
        key: `default-${key}`,
        name: t(`leads.stages.defaults.${key}`),
        error: null,
      }))
  formError.value = null
})

/** Contacts that leave the pipeline because their stage is no longer listed. */
const leaving = computed(() =>
  props.stages
    .filter((stage) => !rows.value.some((row) => row.id === stage.id))
    .reduce((sum, stage) => sum + stage.contactCount, 0),
)

async function submit() {
  if (!editor.value?.validate()) return
  saving.value = true
  formError.value = null
  try {
    await $fetch(`/api/leads/teams/${props.teamId}/stages`, {
      method: 'PUT',
      body: { stages: rows.value.map((row) => ({ id: row.id, name: row.name })) },
    })
    toast.success(t('leads.stages.saved'))
    open.value = false
    emit('saved')
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="t('leads.stages.title')">
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <p class="kern-body">{{ t('leads.stages.lead', { max: LEADS_MAX_STAGES }) }}</p>
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <UiListEditor
        ref="editor"
        v-model="rows"
        :name-label="(position) => t('leads.stages.name', { position })"
        :fallback-name="(position) => t('leads.stages.unnamed', { position })"
        :add-label="t('leads.stages.add')"
        :max="LEADS_MAX_STAGES"
        :required-message="t('leads.stages.nameRequired')"
        :duplicate-message="t('leads.stages.duplicate')"
      />
      <p v-if="!rows.length" class="kern-body ui-muted">{{ t('leads.stages.empty') }}</p>
      <UiAlert
        v-if="leaving"
        variant="warning"
        :title="t('leads.stages.removeHint', { count: leaving }, leaving)"
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">
        {{ t('leads.stages.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
