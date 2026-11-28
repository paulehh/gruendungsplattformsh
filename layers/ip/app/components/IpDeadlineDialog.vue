<script setup lang="ts">
import { DEFAULT_REMINDER_DAYS, REMINDER_DAY_OPTIONS } from '#layers/ip/shared/rights'
import type { IpDeadlineDto } from '#layers/ip/shared/schemas'

/** Create or edit a deadline, including the reminder e-mails. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  rightId: string
  /** Edit this deadline; omit to create one. */
  deadline?: IpDeadlineDto | null
  /** Prefill for a new deadline (typical deadlines). */
  preset?: { title: string; dueDate: string } | null
}>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { reminderLabel } = useIpFormat()
const formId = useId()
const reminderHintId = useId()

const form = reactive({
  title: '',
  dueDate: '',
  note: '',
  reminders: Object.fromEntries(REMINDER_DAY_OPTIONS.map((days) => [days, false])) as Record<
    number,
    boolean
  >,
})
const errors = reactive<{ title: string | null; dueDate: string | null }>({
  title: null,
  dueDate: null,
})
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  const current = props.deadline
  const days: readonly number[] = current?.reminderDays ?? DEFAULT_REMINDER_DAYS
  form.title = current?.title ?? props.preset?.title ?? ''
  form.dueDate = current?.dueDate ?? props.preset?.dueDate ?? ''
  form.note = current?.note ?? ''
  for (const option of REMINDER_DAY_OPTIONS) form.reminders[option] = days.includes(option)
  Object.assign(errors, { title: null, dueDate: null })
  formError.value = null
})

async function submit() {
  errors.title = form.title.trim() ? null : t('ip.deadlines.nameRequired')
  errors.dueDate = form.dueDate ? null : t('ip.deadlines.dueRequired')
  if (errors.title || errors.dueDate) return

  saving.value = true
  formError.value = null
  const body = {
    title: form.title,
    dueDate: form.dueDate,
    note: form.note,
    reminderDays: REMINDER_DAY_OPTIONS.filter((days) => form.reminders[days]),
  }
  try {
    if (props.deadline) {
      await $fetch(`/api/ip/deadlines/${props.deadline.id}`, { method: 'PATCH', body })
      toast.success(t('ip.deadlines.saved'))
    } else {
      await $fetch(`/api/ip/rights/${props.rightId}/deadlines`, { method: 'POST', body })
      toast.success(t('ip.deadlines.created'))
    }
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
  <UiDialog
    v-model:open="open"
    :title="deadline ? t('ip.deadlines.editTitle') : t('ip.deadlines.addTitle')"
  >
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <UiInput
        v-model="form.title"
        :label="t('ip.deadlines.name')"
        :error="errors.title"
        :maxlength="200"
        required
      />
      <UiInput
        v-model="form.dueDate"
        type="date"
        :label="t('ip.deadlines.dueDate')"
        :error="errors.dueDate"
        required
      />
      <fieldset class="kern-fieldset" :aria-describedby="reminderHintId">
        <legend class="kern-label">{{ t('ip.deadlines.reminders') }}</legend>
        <div :id="reminderHintId" class="kern-hint">{{ t('ip.deadlines.remindersHint') }}</div>
        <div class="kern-fieldset__body ip-reminders">
          <UiCheckbox
            v-for="days in REMINDER_DAY_OPTIONS"
            :key="days"
            v-model="form.reminders[days]"
            :label="reminderLabel(days)"
          />
        </div>
      </fieldset>
      <UiTextarea v-model="form.note" :label="t('ip.deadlines.note')" :rows="3" :maxlength="2000" />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">
        {{ t('ip.deadlines.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
