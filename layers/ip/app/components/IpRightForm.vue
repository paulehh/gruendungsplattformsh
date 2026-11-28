<script setup lang="ts">
import { IP_RIGHT_KINDS, IP_RIGHT_STATUSES } from '#layers/ip/shared/rights'
import type { IpRightDto } from '#layers/ip/shared/schemas'

/** Master data of a right: form for those who may manage it, otherwise a summary. */
const props = defineProps<{ right: IpRightDto; editable: boolean }>()
const emit = defineEmits<{ saved: [right: IpRightDto] }>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()

function fromRight(right: IpRightDto) {
  return {
    kind: right.kind as string,
    title: right.title,
    status: right.status as string,
    applicant: right.applicant,
    office: right.office,
    applicationNumber: right.applicationNumber,
    filingDate: right.filingDate ?? '',
    priorityDate: right.priorityDate ?? '',
    publicationDate: right.publicationDate ?? '',
    grantDate: right.grantDate ?? '',
    costsTotal: right.costsTotal === null ? '' : String(Number(right.costsTotal)),
    notes: right.notes,
  }
}

const form = reactive(fromRight(props.right))
watch(
  () => props.right,
  (right) => Object.assign(form, fromRight(right)),
)
const titleError = ref<string | null>(null)
const formError = ref<string | null>(null)
const saving = ref(false)

const kindOptions = IP_RIGHT_KINDS.map((value) => ({ value, label: t(`ip.kinds.${value}`) }))
const statusOptions = IP_RIGHT_STATUSES.map((value) => ({
  value,
  label: t(`ip.statuses.${value}`),
}))

async function submit() {
  titleError.value = form.title.trim() ? null : t('ip.create.nameRequired')
  if (titleError.value) return
  saving.value = true
  formError.value = null
  try {
    const costs = String(form.costsTotal).trim().replace(',', '.')
    const right = await $fetch<IpRightDto>(`/api/ip/rights/${props.right.id}`, {
      method: 'PATCH',
      body: { ...form, costsTotal: costs === '' ? null : Number(costs) },
    })
    toast.success(t('ip.detail.saved'))
    emit('saved', right)
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

const summary = computed(() => {
  const right = props.right
  const day = (value: string | null) => (value ? format.day(value) : null)
  return [
    ['applicationNumber', right.applicationNumber || null],
    ['applicant', right.applicant || null],
    ['office', right.office || null],
    ['filingDate', day(right.filingDate)],
    ['priorityDate', day(right.priorityDate)],
    ['publicationDate', day(right.publicationDate)],
    ['grantDate', day(right.grantDate)],
    ['costsTotal', right.costsTotal === null ? null : format.currency(right.costsTotal)],
  ] as const
})
</script>

<template>
  <form v-if="editable" class="ui-form ui-form--wide" novalidate @submit.prevent="submit">
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <div class="ui-grid ui-grid--3">
      <UiSelect v-model="form.kind" :label="t('ip.create.kind')" :options="kindOptions" required />
      <UiInput
        v-model="form.title"
        :label="t('ip.create.name')"
        :error="titleError"
        :maxlength="200"
        required
      />
      <UiSelect
        v-model="form.status"
        :label="t('ip.create.status')"
        :options="statusOptions"
        required
      />
      <UiInput
        v-model="form.applicationNumber"
        :label="t('ip.detail.fields.applicationNumber')"
        :maxlength="100"
      />
      <UiInput
        v-model="form.applicant"
        :label="t('ip.detail.fields.applicant')"
        :hint="t('ip.detail.fields.applicantHint')"
        :maxlength="200"
      />
      <UiInput
        v-model="form.office"
        :label="t('ip.detail.fields.office')"
        :hint="t('ip.detail.fields.officeHint')"
        :maxlength="100"
      />
      <UiInput v-model="form.filingDate" type="date" :label="t('ip.detail.fields.filingDate')" />
      <UiInput
        v-model="form.priorityDate"
        type="date"
        :label="t('ip.detail.fields.priorityDate')"
        :hint="t('ip.detail.fields.priorityDateHint')"
      />
      <UiInput
        v-model="form.publicationDate"
        type="date"
        :label="t('ip.detail.fields.publicationDate')"
      />
      <UiInput v-model="form.grantDate" type="date" :label="t('ip.detail.fields.grantDate')" />
      <UiInput
        v-model="form.costsTotal"
        type="number"
        inputmode="decimal"
        step="0.01"
        min="0"
        :label="t('ip.detail.fields.costsTotal')"
        :hint="t('ip.detail.fields.costsTotalHint')"
      />
    </div>
    <UiTextarea
      v-model="form.notes"
      :label="t('ip.detail.fields.notes')"
      :rows="4"
      :maxlength="10000"
    />
    <div>
      <UiButton type="submit" icon="save" :loading="saving">{{ t('ip.detail.save') }}</UiButton>
    </div>
  </form>

  <div v-else class="ui-stack">
    <dl class="kern-description-list">
      <div v-for="[key, value] in summary" :key="key" class="kern-description-list-item">
        <dt class="kern-description-list-item__key">{{ t(`ip.detail.summary.${key}`) }}</dt>
        <dd class="kern-description-list-item__value">
          {{ value ?? t('ip.detail.summary.empty') }}
        </dd>
      </div>
      <div class="kern-description-list-item">
        <dt class="kern-description-list-item__key">{{ t('ip.detail.summary.notes') }}</dt>
        <dd class="kern-description-list-item__value ip-prewrap">
          {{ right.notes || t('ip.detail.summary.empty') }}
        </dd>
      </div>
    </dl>
  </div>
</template>
