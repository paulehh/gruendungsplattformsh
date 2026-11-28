<script setup lang="ts">
import type { NewsItemDto } from '#layers/news/shared/schemas'
import { SUMMARY_MAX } from '#layers/news/shared/schemas'

/**
 * Edit an item (title, summary, deadline) or enter one by hand – for calls
 * that no source delivers. Items entered by hand are curated right away.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ item?: NewsItemDto | null }>()
const emit = defineEmits<{ saved: [item: NewsItemDto] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()

const form = reactive({ title: '', url: '', summary: '', deadline: '' })
const errors = reactive<{ title: string | null; url: string | null }>({ title: null, url: null })
const formError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  form.title = props.item?.title ?? ''
  form.url = props.item?.url ?? ''
  form.summary = props.item?.summary ?? ''
  form.deadline = props.item?.deadline ?? ''
  Object.assign(errors, { title: null, url: null })
  formError.value = null
})

function validUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

async function submit() {
  errors.title = form.title.trim() ? null : t('news.form.titleRequired')
  errors.url = props.item || validUrl(form.url) ? null : t('news.form.urlInvalid')
  if (errors.title || errors.url) return
  saving.value = true
  formError.value = null
  try {
    const body = { title: form.title, summary: form.summary, deadline: form.deadline }
    const saved = props.item
      ? await $fetch<NewsItemDto>(`/api/news/items/${props.item.id}`, { method: 'PATCH', body })
      : await $fetch<NewsItemDto>('/api/news/items', {
          method: 'POST',
          body: { ...body, url: form.url },
        })
    toast.success(props.item ? t('news.form.saved') : t('news.form.created'))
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
  <UiDialog v-model:open="open" :title="item ? t('news.form.editTitle') : t('news.form.addTitle')">
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <p v-if="!item" class="kern-body">{{ t('news.form.addLead') }}</p>
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <UiInput
        v-model="form.title"
        :label="t('news.form.title')"
        :error="errors.title"
        :maxlength="300"
        required
      />
      <UiInput
        v-if="!item"
        v-model="form.url"
        type="url"
        :label="t('news.form.url')"
        :hint="t('news.form.urlHint')"
        :error="errors.url"
        :maxlength="2000"
        required
      />
      <UiTextarea
        v-model="form.summary"
        :label="t('news.form.summary')"
        :hint="t('news.form.summaryHint')"
        :rows="5"
        :maxlength="SUMMARY_MAX"
      />
      <UiInput
        v-model="form.deadline"
        type="date"
        :label="t('news.form.deadline')"
        :hint="item ? t('news.form.deadlineHint') : undefined"
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">{{ t('news.form.save') }}</UiButton>
    </template>
  </UiDialog>
</template>
