<script setup lang="ts">
import type { TeamDetailDto } from '#layers/core/shared/schemas'
import { TEAM_STATUSES } from '#layers/core/shared/schemas'
import type { CrmMetaDto } from '#layers/crm/shared/schemas'

/** Create or edit a founding team. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  meta: CrmMetaDto | null | undefined
  /** Edit this team; omit to create a new one. */
  team?: TeamDetailDto | null
}>()
const emit = defineEmits<{ saved: [id: string] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()

const form = reactive({
  name: '',
  tagline: '',
  description: '',
  universityId: '',
  phaseId: '',
  leadAdvisorId: '',
  foundedOn: '',
  status: 'active',
})
const nameError = ref<string | null>(null)
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  Object.assign(form, {
    name: props.team?.name ?? '',
    tagline: props.team?.tagline ?? '',
    description: props.team?.description ?? '',
    universityId: props.team?.universityId ?? '',
    phaseId: props.team?.phaseId ?? '',
    leadAdvisorId: props.team?.leadAdvisorId ?? '',
    foundedOn: props.team?.foundedOn ?? '',
    status: props.team?.status ?? 'active',
  })
  nameError.value = null
  formError.value = null
})

const statusOptions = TEAM_STATUSES.map((value) => ({
  value,
  label: t(`core.teamStatus.${value}`),
}))
const toOptions = (list: Array<{ id: string; name: string }> | undefined) =>
  (list ?? []).map((item) => ({ value: item.id, label: item.name }))

async function submit() {
  nameError.value = form.name.trim() ? null : t('crm.teams.errors.nameRequired')
  if (nameError.value) return
  saving.value = true
  formError.value = null
  const body = {
    name: form.name,
    tagline: form.tagline,
    description: form.description,
    universityId: form.universityId || null,
    phaseId: form.phaseId || null,
    leadAdvisorId: form.leadAdvisorId || null,
    foundedOn: form.foundedOn || null,
  }
  try {
    const saved = props.team
      ? await $fetch<{ id: string }>(`/api/crm/teams/${props.team.id}`, {
          method: 'PATCH',
          body: { ...body, status: form.status },
        })
      : await $fetch<{ id: string }>('/api/crm/teams', { method: 'POST', body })
    open.value = false
    toast.success(props.team ? t('ui.saved') : t('crm.teams.created'))
    emit('saved', saved.id)
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog
    v-model:open="open"
    :title="team ? t('crm.teams.editTitle') : t('crm.teams.createTitle')"
  >
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <UiInput
        v-model="form.name"
        :label="t('crm.teams.fields.name')"
        :error="nameError"
        :maxlength="120"
        required
      />
      <UiInput
        v-model="form.tagline"
        :label="t('crm.teams.fields.tagline')"
        :hint="t('crm.teams.fields.taglineHint')"
        :maxlength="200"
      />
      <UiTextarea v-model="form.description" :label="t('crm.teams.fields.description')" :rows="4" />
      <UiSelect
        v-model="form.phaseId"
        :label="t('crm.teams.fields.phase')"
        :options="toOptions(meta?.phases)"
        :placeholder="team ? t('crm.teams.fields.noPhase') : t('crm.teams.fields.firstPhase')"
      />
      <UiSelect
        v-model="form.universityId"
        :label="t('crm.teams.fields.university')"
        :options="toOptions(meta?.universities)"
        :placeholder="t('crm.teams.fields.noUniversity')"
      />
      <UiSelect
        v-model="form.leadAdvisorId"
        :label="t('crm.teams.fields.leadAdvisor')"
        :options="toOptions(meta?.advisors)"
        :placeholder="t('crm.teams.fields.noAdvisor')"
      />
      <UiInput v-model="form.foundedOn" :label="t('crm.teams.fields.foundedOn')" type="date" />
      <UiSelect
        v-if="team"
        v-model="form.status"
        :label="t('crm.teams.fields.status')"
        :options="statusOptions"
        required
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">{{ t('ui.actions.save') }}</UiButton>
    </template>
  </UiDialog>
</template>
