<script setup lang="ts">
import type { LeadsContactDto, LeadsStageDto } from '#layers/leads/shared/schemas'
import { LEADS_CONTACT_KINDS } from '#layers/leads/shared/schemas'

/** Create or edit a contact of the own team. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  teamId: string
  stages: LeadsStageDto[]
  /** Edit this contact; omit to create one. */
  contact?: LeadsContactDto | null
}>()
const emit = defineEmits<{ saved: [contact: LeadsContactDto] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^[\d\s+()/.-]*$/

const empty = () => ({
  name: '',
  company: '',
  role: '',
  kind: 'customer' as string,
  stageId: '',
  email: '',
  phone: '',
  nextStep: '',
  nextStepOn: '',
  notes: '',
})
const form = reactive(empty())
const errors = reactive<{ name: string | null; email: string | null; phone: string | null }>({
  name: null,
  email: null,
  phone: null,
})
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  const current = props.contact
  Object.assign(
    form,
    current
      ? {
          name: current.name,
          company: current.company,
          role: current.role,
          kind: current.kind,
          stageId: current.stageId ?? '',
          email: current.email,
          phone: current.phone,
          nextStep: current.nextStep,
          nextStepOn: current.nextStepOn ?? '',
          notes: current.notes,
        }
      : empty(),
  )
  Object.assign(errors, { name: null, email: null, phone: null })
  formError.value = null
})

const kindOptions = computed(() =>
  LEADS_CONTACT_KINDS.map((value) => ({ value, label: t(`leads.kinds.${value}`) })),
)
const stageOptions = computed(() =>
  props.stages.map((stage) => ({ value: stage.id, label: stage.name })),
)

async function submit() {
  errors.name = form.name.trim() ? null : t('leads.contact.nameRequired')
  errors.email =
    !form.email.trim() || EMAIL.test(form.email.trim()) ? null : t('leads.contact.emailInvalid')
  errors.phone = PHONE.test(form.phone.trim()) ? null : t('leads.contact.phoneInvalid')
  if (errors.name || errors.email || errors.phone) return

  saving.value = true
  formError.value = null
  const body = { ...form }
  try {
    const saved = props.contact
      ? await $fetch<LeadsContactDto>(`/api/leads/contacts/${props.contact.id}`, {
          method: 'PATCH',
          body,
        })
      : await $fetch<LeadsContactDto>(`/api/leads/teams/${props.teamId}/contacts`, {
          method: 'POST',
          body,
        })
    toast.success(
      props.contact ? t('leads.contact.saved') : t('leads.contact.created', { name: saved.name }),
    )
    open.value = false
    emit('saved', saved)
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
    :title="contact ? t('leads.contact.editTitle') : t('leads.contact.createTitle')"
  >
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <UiInput
        v-model="form.name"
        :label="t('leads.contact.fields.name')"
        :error="errors.name"
        :maxlength="200"
        autocomplete="off"
        required
      />
      <UiInput
        v-model="form.company"
        :label="t('leads.contact.fields.company')"
        :maxlength="200"
        autocomplete="off"
      />
      <UiInput
        v-model="form.role"
        :label="t('leads.contact.fields.role')"
        :hint="t('leads.contact.fields.roleHint')"
        :maxlength="200"
        autocomplete="off"
      />
      <UiSelect
        v-model="form.kind"
        :label="t('leads.contact.fields.kind')"
        :options="kindOptions"
        required
      />
      <UiSelect
        v-model="form.stageId"
        :label="t('leads.contact.fields.stage')"
        :options="stageOptions"
        :placeholder="t('leads.contact.fields.noStage')"
        hide-optional
      />
      <UiInput
        v-model="form.email"
        type="email"
        :label="t('leads.contact.fields.email')"
        :error="errors.email"
        :maxlength="320"
        autocomplete="off"
      />
      <UiInput
        v-model="form.phone"
        type="tel"
        :label="t('leads.contact.fields.phone')"
        :error="errors.phone"
        :maxlength="50"
        autocomplete="off"
      />
      <UiInput
        v-model="form.nextStep"
        :label="t('leads.contact.fields.nextStep')"
        :hint="t('leads.contact.fields.nextStepHint')"
        :maxlength="300"
        autocomplete="off"
      />
      <UiInput
        v-model="form.nextStepOn"
        type="date"
        :label="t('leads.contact.fields.nextStepOn')"
      />
      <UiTextarea
        v-model="form.notes"
        :label="t('leads.contact.fields.notes')"
        :rows="4"
        :maxlength="10000"
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">
        {{ t('ui.actions.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
