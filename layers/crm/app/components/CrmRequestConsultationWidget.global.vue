<script setup lang="ts">
import type { ConsultationDto } from '#layers/crm/shared/schemas'
import { CONSULTATION_TOPICS } from '#layers/crm/shared/schemas'

/** Start page card for founders: ask the advisory team for a personal consultation. */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { session } = useSession()
const { reasonLabel, consultationVariant } = useCrmFormat()
const formId = useId()

const { data: requests, refresh } = await useFetch<ConsultationDto[]>('/api/crm/consultations', {
  query: { pending: 'true' },
  default: () => [],
})

const teams = computed(() => session.value?.teams ?? [])
const teamOptions = computed(() =>
  teams.value.map((team) => ({ value: team.id, label: team.name })),
)
const topicOptions = CONSULTATION_TOPICS.map((value) => ({
  value,
  label: t(`crm.consultations.reasons.${value}`),
}))

const open = ref(false)
const saving = ref(false)
const form = reactive({ teamId: '', reason: 'general', summary: '' })
const summaryError = ref<string | null>(null)
const formError = ref<string | null>(null)

function openDialog() {
  Object.assign(form, { teamId: teams.value[0]?.id ?? '', reason: 'general', summary: '' })
  summaryError.value = null
  formError.value = null
  open.value = true
}

async function submit() {
  summaryError.value = form.summary.trim() ? null : t('crm.consultations.request.summaryRequired')
  if (summaryError.value) return
  saving.value = true
  formError.value = null
  try {
    await $fetch('/api/crm/consultations', { method: 'POST', body: { ...form } })
    open.value = false
    toast.success(t('crm.consultations.request.sent'))
    await refresh()
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiCard :title="t('crm.consultations.request.title')">
    <p class="kern-body">{{ t('crm.consultations.request.text') }}</p>
    <template v-if="requests.length">
      <h3 class="kern-label">{{ t('crm.consultations.request.pending') }}</h3>
      <ul class="ui-plain-list ui-stack ui-stack--sm">
        <li v-for="request in requests" :key="request.id" class="ui-row">
          <UiBadge :variant="consultationVariant(request.status)">
            {{ t(`crm.consultations.status.${request.status}`) }}
          </UiBadge>
          <span class="kern-body kern-body--small">
            {{ reasonLabel(request.reason) }} ·
            {{ t('crm.consultations.requestedAt', { date: format.date(request.createdAt) }) }}
          </span>
        </li>
      </ul>
    </template>
    <template #footer>
      <UiButton icon="forum" @click="openDialog">{{
        t('crm.consultations.request.action')
      }}</UiButton>
    </template>

    <UiDialog v-model:open="open" :title="t('crm.consultations.request.dialogTitle')">
      <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
      <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
        <UiSelect
          v-if="teamOptions.length > 1"
          v-model="form.teamId"
          :label="t('crm.consultations.request.team')"
          :options="teamOptions"
          required
        />
        <UiSelect
          v-model="form.reason"
          :label="t('crm.consultations.request.topic')"
          :options="topicOptions"
          required
        />
        <UiTextarea
          v-model="form.summary"
          :label="t('crm.consultations.request.summary')"
          :hint="t('crm.consultations.request.summaryHint')"
          :error="summaryError"
          :rows="5"
          :maxlength="4000"
          required
        />
      </form>
      <template #footer>
        <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
        <UiButton type="submit" :form="formId" icon="send" :loading="saving">
          {{ t('crm.consultations.request.submit') }}
        </UiButton>
      </template>
    </UiDialog>
  </UiCard>
</template>
