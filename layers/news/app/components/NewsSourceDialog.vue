<script setup lang="ts">
import type { NewsSourceDto, NewsSourceKind } from '#layers/news/shared/schemas'
import { NEWS_SOURCE_KINDS } from '#layers/news/shared/schemas'

/** Create or edit a source: a RSS/Atom feed or a web page without a feed. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ source?: NewsSourceDto | null }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()

const form = reactive({
  name: '',
  url: '',
  kind: 'rss' as NewsSourceKind,
  linkFilter: '',
  active: true,
})
const errors = reactive<{ name: string | null; url: string | null }>({ name: null, url: null })
const formError = ref<string | null>(null)
const saving = ref(false)

const kindOptions = NEWS_SOURCE_KINDS.map((value) => ({
  value,
  label: t(`news.sources.kinds.${value}`),
}))

watch(open, (isOpen) => {
  if (!isOpen) return
  form.name = props.source?.name ?? ''
  form.url = props.source?.url ?? ''
  form.kind = props.source?.kind ?? 'rss'
  form.linkFilter = props.source?.linkFilter ?? ''
  form.active = props.source?.active ?? true
  Object.assign(errors, { name: null, url: null })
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
  errors.name = form.name.trim() ? null : t('news.sources.nameRequired')
  errors.url = validUrl(form.url) ? null : t('news.sources.urlInvalid')
  if (errors.name || errors.url) return
  saving.value = true
  formError.value = null
  const body = {
    name: form.name,
    url: form.url.trim(),
    kind: form.kind,
    linkFilter: form.kind === 'web' ? form.linkFilter : '',
    active: form.active,
  }
  try {
    if (props.source) {
      await $fetch(`/api/news/sources/${props.source.id}`, { method: 'PATCH', body })
      toast.success(t('news.sources.saved'))
    } else {
      await $fetch('/api/news/sources', { method: 'POST', body })
      toast.success(t('news.sources.created'))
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
    :title="source ? t('news.sources.editTitle') : t('news.sources.addTitle')"
  >
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <UiInput
        v-model="form.name"
        :label="t('news.sources.name')"
        :error="errors.name"
        :maxlength="120"
        required
      />
      <UiSelect
        v-model="form.kind"
        :label="t('news.sources.kind')"
        :options="kindOptions"
        required
      />
      <UiInput
        v-model="form.url"
        type="url"
        :label="t('news.sources.url')"
        :hint="t(`news.sources.urlHint.${form.kind}`)"
        :error="errors.url"
        :maxlength="2000"
        required
      />
      <UiInput
        v-if="form.kind === 'web'"
        v-model="form.linkFilter"
        :label="t('news.sources.linkFilter')"
        :hint="t('news.sources.linkFilterHint')"
        :maxlength="200"
      />
      <UiCheckbox
        v-model="form.active"
        :label="t('news.sources.active')"
        :hint="t('news.sources.activeHint')"
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">{{
        t('news.sources.save')
      }}</UiButton>
    </template>
  </UiDialog>
</template>
