<script setup lang="ts">
import { fromZonedInput, toZonedInput } from '#layers/crm/shared/calendar'
import type { AppointmentDto } from '#layers/crm/shared/schemas'
import { APPOINTMENT_KINDS } from '#layers/crm/shared/schemas'

/**
 * Appointment dialog: create/edit form for the advisory team, read-only
 * details for everyone else.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  /** Edit or show this appointment; omit to create a new one. */
  appointment?: AppointmentDto | null
  /** Fixed team (team detail page) – hides the team select. */
  teamId?: string
  teams?: ReadonlyArray<{ id: string; name: string }>
  readonly?: boolean
}>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { appointmentRange } = useCrmFormat()
const formId = useId()

const form = reactive({
  title: '',
  kind: 'consultation',
  teamId: '',
  startsAt: '',
  endsAt: '',
  location: '',
  description: '',
  visibleToTeam: true,
})
const errors = reactive<{ title: string | null; startsAt: string | null; endsAt: string | null }>({
  title: null,
  startsAt: null,
  endsAt: null,
})
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  const current = props.appointment
  Object.assign(form, {
    title: current?.title ?? '',
    kind: current?.kind ?? 'consultation',
    teamId: current ? (current.teamId ?? '') : (props.teamId ?? ''),
    startsAt: current ? toZonedInput(current.startsAt) : '',
    endsAt: current?.endsAt ? toZonedInput(current.endsAt) : '',
    location: current?.location ?? '',
    description: current?.description ?? '',
    visibleToTeam: current?.visibleToTeam ?? true,
  })
  Object.assign(errors, { title: null, startsAt: null, endsAt: null })
  formError.value = null
})

const kindOptions = APPOINTMENT_KINDS.map((value) => ({
  value,
  label: t(`crm.appointments.kind.${value}`),
}))
const teamOptions = computed(() =>
  (props.teams ?? []).map((team) => ({ value: team.id, label: team.name })),
)
const title = computed(() =>
  props.readonly
    ? t('crm.appointments.detailTitle')
    : props.appointment
      ? t('crm.appointments.editTitle')
      : t('crm.appointments.createTitle'),
)

async function submit() {
  errors.title = form.title.trim() ? null : t('crm.appointments.errors.titleRequired')
  errors.startsAt = form.startsAt ? null : t('crm.appointments.errors.startRequired')
  errors.endsAt =
    form.startsAt && form.endsAt && form.endsAt <= form.startsAt
      ? t('crm.appointments.errors.endBeforeStart')
      : null
  if (errors.title || errors.startsAt || errors.endsAt) return

  saving.value = true
  formError.value = null
  const body = {
    title: form.title,
    kind: form.kind,
    teamId: form.teamId || null,
    startsAt: fromZonedInput(form.startsAt).toISOString(),
    endsAt: form.endsAt ? fromZonedInput(form.endsAt).toISOString() : null,
    location: form.location,
    description: form.description,
    visibleToTeam: form.visibleToTeam,
  }
  try {
    if (props.appointment) {
      await $fetch(`/api/crm/appointments/${props.appointment.id}`, { method: 'PATCH', body })
    } else {
      await $fetch('/api/crm/appointments', { method: 'POST', body })
    }
    open.value = false
    toast.success(t('crm.appointments.saved'))
    emit('saved')
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

async function remove() {
  const current = props.appointment
  if (!current || !window.confirm(t('crm.appointments.deleteConfirm', { title: current.title })))
    return
  try {
    await $fetch(`/api/crm/appointments/${current.id}`, { method: 'DELETE' })
    open.value = false
    toast.success(t('ui.deleted'))
    emit('saved')
  } catch (error) {
    formError.value = apiError(error)
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="title">
    <template v-if="readonly && appointment">
      <dl class="kern-description-list">
        <div class="kern-description-list-item">
          <dt class="kern-description-list-item__key">{{ t('crm.appointments.fields.title') }}</dt>
          <dd class="kern-description-list-item__value">{{ appointment.title }}</dd>
        </div>
        <div class="kern-description-list-item">
          <dt class="kern-description-list-item__key">{{ t('crm.appointments.fields.kind') }}</dt>
          <dd class="kern-description-list-item__value">
            {{ t(`crm.appointments.kind.${appointment.kind}`) }}
          </dd>
        </div>
        <div class="kern-description-list-item">
          <dt class="kern-description-list-item__key">{{ t('crm.appointments.fields.when') }}</dt>
          <dd class="kern-description-list-item__value">{{ appointmentRange(appointment) }}</dd>
        </div>
        <div v-if="appointment.teamName" class="kern-description-list-item">
          <dt class="kern-description-list-item__key">{{ t('crm.appointments.fields.team') }}</dt>
          <dd class="kern-description-list-item__value">{{ appointment.teamName }}</dd>
        </div>
        <div v-if="appointment.location" class="kern-description-list-item">
          <dt class="kern-description-list-item__key">
            {{ t('crm.appointments.fields.location') }}
          </dt>
          <dd class="kern-description-list-item__value">{{ appointment.location }}</dd>
        </div>
        <div v-if="appointment.description" class="kern-description-list-item">
          <dt class="kern-description-list-item__key">
            {{ t('crm.appointments.fields.description') }}
          </dt>
          <dd class="kern-description-list-item__value crm-prewrap">
            {{ appointment.description }}
          </dd>
        </div>
      </dl>
    </template>

    <template v-else>
      <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
      <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
        <UiInput
          v-model="form.title"
          :label="t('crm.appointments.fields.title')"
          :error="errors.title"
          :maxlength="200"
          required
        />
        <UiSelect
          v-model="form.kind"
          :label="t('crm.appointments.fields.kind')"
          :options="kindOptions"
          required
        />
        <UiSelect
          v-if="!teamId"
          v-model="form.teamId"
          :label="t('crm.appointments.fields.team')"
          :options="teamOptions"
          :placeholder="t('crm.appointments.fields.noTeam')"
          required
        />
        <UiInput
          v-model="form.startsAt"
          :label="t('crm.appointments.fields.startsAt')"
          :hint="t('crm.appointments.fields.timeHint')"
          :error="errors.startsAt"
          type="datetime-local"
          required
        />
        <UiInput
          v-model="form.endsAt"
          :label="t('crm.appointments.fields.endsAt')"
          :error="errors.endsAt"
          type="datetime-local"
        />
        <UiInput
          v-model="form.location"
          :label="t('crm.appointments.fields.location')"
          :maxlength="200"
        />
        <UiTextarea
          v-model="form.description"
          :label="t('crm.appointments.fields.description')"
          :rows="3"
        />
        <UiCheckbox
          v-if="form.teamId"
          v-model="form.visibleToTeam"
          :label="t('crm.appointments.fields.visibleToTeam')"
          :hint="t('crm.appointments.fields.visibleHint')"
        />
      </form>
    </template>

    <template #footer>
      <template v-if="readonly">
        <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.close') }}</UiButton>
      </template>
      <template v-else>
        <UiButton v-if="appointment" variant="tertiary" icon="delete" @click="remove">
          {{ t('crm.appointments.delete') }}
        </UiButton>
        <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
        <UiButton type="submit" :form="formId" :loading="saving">{{
          t('ui.actions.save')
        }}</UiButton>
      </template>
    </template>
  </UiDialog>
</template>
