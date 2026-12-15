<script setup lang="ts">
import type {
  ArticleDetailDto,
  CategoryListDto,
  FaqEntryDto,
} from '#layers/knowledge/shared/schemas'
import { MAX_TITLE_LENGTH } from '#layers/knowledge/shared/schemas'

/**
 * Add or edit one entry of the cheat sheet (D9). An entry is an article of
 * type `faq`: the question is the title, the answer the Markdown body. It is
 * published right away and only ever visible to the advisory team.
 */
const props = defineProps<{ entry?: FaqEntryDto | null; categories: CategoryListDto | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [entry: ArticleDetailDto] }>()

/** Answers are meant to be short; the knowledge base allows long articles elsewhere. */
const MAX_ANSWER_LENGTH = 5000

const { t } = useI18n()
const apiError = useApiError()
const formId = useId()

const form = reactive({ question: '', answer: '', categoryId: '' })
const errors = reactive<{ question: string | null; answer: string | null }>({
  question: null,
  answer: null,
})
const failure = ref<string | null>(null)
const saving = ref(false)

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    form.question = props.entry?.question ?? ''
    form.answer = props.entry?.answer ?? ''
    form.categoryId = props.entry?.categoryId ?? ''
    errors.question = null
    errors.answer = null
    failure.value = null
  },
  { immediate: true },
)

const categoryOptions = computed(() =>
  (props.categories?.categories ?? []).map((category) => ({
    value: category.id,
    label: category.name,
  })),
)

async function save() {
  errors.question = form.question.trim() ? null : t('knowledge.faq.errors.question')
  errors.answer = form.answer.trim() ? null : t('knowledge.faq.errors.answer')
  if (errors.question || errors.answer) return
  saving.value = true
  failure.value = null
  const body = {
    title: form.question,
    body: form.answer.trim(),
    categoryId: form.categoryId || null,
  }
  try {
    const saved = props.entry
      ? await $fetch<ArticleDetailDto>(`/api/knowledge/articles/${props.entry.id}`, {
          method: 'PATCH',
          body,
        })
      : await $fetch<ArticleDetailDto>('/api/knowledge/articles', {
          method: 'POST',
          body: { ...body, type: 'faq', status: 'published', audience: 'advisors' },
        })
    open.value = false
    emit('saved', saved)
  } catch (error) {
    failure.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog
    v-model:open="open"
    :title="entry ? t('knowledge.faq.editTitle') : t('knowledge.faq.createTitle')"
    wide
  >
    <div class="ui-stack">
      <UiAlert v-if="failure" variant="danger" :title="failure" live="alert" />
      <form :id="formId" class="ui-form" novalidate @submit.prevent="save">
        <UiInput
          v-model="form.question"
          :label="t('knowledge.faq.fields.question')"
          :hint="t('knowledge.faq.fields.questionHint')"
          :error="errors.question"
          :maxlength="MAX_TITLE_LENGTH"
          required
        />
        <UiTextarea
          v-model="form.answer"
          :label="t('knowledge.faq.fields.answer')"
          :hint="t('knowledge.faq.fields.answerHint')"
          :error="errors.answer"
          :rows="6"
          :maxlength="MAX_ANSWER_LENGTH"
          required
        />
        <UiSelect
          v-model="form.categoryId"
          :label="t('knowledge.faq.fields.category')"
          :options="categoryOptions"
          :placeholder="t('knowledge.faq.fields.noCategory')"
        />
      </form>
    </div>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">{{ t('ui.actions.save') }}</UiButton>
    </template>
  </UiDialog>
</template>
