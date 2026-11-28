<script setup lang="ts">
import { IP_RIGHT_KINDS, IP_RIGHT_STATUSES } from '#layers/ip/shared/rights'
import type { IpRightDto } from '#layers/ip/shared/schemas'

/** Captures a new right with the essentials; the details follow on its page. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()

const form = reactive({ kind: 'patent', title: '', status: 'idea' })
const titleError = ref<string | null>(null)
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  Object.assign(form, { kind: 'patent', title: '', status: 'idea' })
  titleError.value = null
  formError.value = null
})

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
    const right = await $fetch<IpRightDto>('/api/ip/rights', {
      method: 'POST',
      body: { teamId: props.teamId, ...form },
    })
    open.value = false
    toast.success(t('ip.create.created'))
    await navigateTo(`/schutzrechte/${right.teamId}/${right.id}`)
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="t('ip.create.title')">
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <UiSelect v-model="form.kind" :label="t('ip.create.kind')" :options="kindOptions" required />
      <UiInput
        v-model="form.title"
        :label="t('ip.create.name')"
        :hint="t('ip.create.nameHint')"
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
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">
        {{ t('ip.create.submit') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
