<script setup lang="ts">
import { MAX_LEVEL, MIN_LEVEL } from '#layers/knowledge/shared/dimensions'
import type { ArticleDetailDto, CategoryListDto } from '#layers/knowledge/shared/schemas'
import {
  ARTICLE_AUDIENCES,
  ARTICLE_STATUSES,
  ARTICLE_TYPES,
  isHttpUrl,
  MAX_SUMMARY_LENGTH,
  MAX_TITLE_LENGTH,
} from '#layers/knowledge/shared/schemas'

/** Create/edit form for an article. Without `article` a new one is created. */
const props = defineProps<{ article?: ArticleDetailDto }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { dimensions } = useKnowledgeDimensions()

const { data: categoryData } = await useFetch<CategoryListDto>('/api/knowledge/categories')

const form = reactive({
  title: props.article?.title ?? '',
  categoryId: props.article?.categoryId ?? '',
  type: props.article?.type ?? 'article',
  summary: props.article?.summary ?? '',
  url: props.article?.url ?? '',
  body: props.article?.body ?? '',
  tags: props.article?.tags.join(', ') ?? '',
  status: props.article?.status ?? 'draft',
  audience: props.article?.audience ?? 'all',
  links: props.article?.links.map((link) => ({ ...link })) ?? [],
})
const errors = reactive<{ title: string | null; url: string | null; links: string | null }>({
  title: null,
  url: null,
  links: null,
})
const failure = ref<string | null>(null)
const saving = ref(false)
const bodyTab = ref('write')

const categoryOptions = computed(() =>
  (categoryData.value?.categories ?? []).map((category) => ({
    value: category.id,
    label: category.name,
  })),
)
const typeOptions = ARTICLE_TYPES.map((value) => ({ value, label: t(`knowledge.type.${value}`) }))
const statusOptions = ARTICLE_STATUSES.map((value) => ({
  value,
  label: t(`knowledge.status.${value}`),
}))
const audienceOptions = ARTICLE_AUDIENCES.map((value) => ({
  value,
  label: t(`knowledge.audience.${value}`),
}))
const levelOptions = Array.from({ length: MAX_LEVEL - MIN_LEVEL + 1 }, (_, index) => ({
  value: MIN_LEVEL + index,
  label: String(MIN_LEVEL + index),
}))
const dimensionOptions = computed(() => {
  const options = dimensions.value.map((dimension) => ({
    value: dimension.key,
    label: dimension.name,
  }))
  // Keep links to dimensions that are no longer part of the model editable.
  for (const link of form.links) {
    if (!options.some((option) => option.value === link.dimensionKey)) {
      options.push({ value: link.dimensionKey, label: link.dimensionKey })
    }
  }
  return options
})

function addLink() {
  form.links.push({
    dimensionKey: dimensions.value[0]?.key ?? 'customer',
    levelMin: MIN_LEVEL,
    levelMax: MAX_LEVEL,
  })
}

function validate(): boolean {
  const url = form.url.trim()
  errors.title = form.title.trim() ? null : t('knowledge.form.errors.titleRequired')
  errors.url =
    form.type === 'link' && !url
      ? t('knowledge.form.errors.urlRequired')
      : url && !isHttpUrl(url)
        ? t('knowledge.form.errors.urlInvalid')
        : null
  errors.links = form.links.some((link) => Number(link.levelMin) > Number(link.levelMax))
    ? t('knowledge.form.errors.levelRange')
    : null
  return !errors.title && !errors.url && !errors.links
}

async function submit() {
  failure.value = null
  if (!validate()) {
    failure.value = t('errors.validation_failed')
    return
  }
  saving.value = true
  const body = {
    title: form.title,
    categoryId: form.categoryId || null,
    type: form.type,
    summary: form.summary,
    url: form.url.trim() || null,
    body: form.body,
    tags: [
      ...new Set(
        form.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ],
    status: form.status,
    audience: form.audience,
    links: form.links.map((link) => ({
      dimensionKey: link.dimensionKey,
      levelMin: Number(link.levelMin),
      levelMax: Number(link.levelMax),
    })),
  }
  try {
    const saved = props.article
      ? await $fetch<ArticleDetailDto>(`/api/knowledge/articles/${props.article.id}`, {
          method: 'PATCH',
          body,
        })
      : await $fetch<ArticleDetailDto>('/api/knowledge/articles', { method: 'POST', body })
    toast.success(t('ui.saved'))
    await navigateTo(`/wissen/${saved.slug}`)
  } catch (error) {
    failure.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="ui-form ui-form--wide" novalidate @submit.prevent="submit">
    <UiAlert v-if="failure" variant="danger" :title="failure" live="alert" />

    <UiInput
      v-model="form.title"
      :label="t('knowledge.form.title')"
      :error="errors.title"
      :maxlength="MAX_TITLE_LENGTH"
      required
    />

    <div class="kb-form__grid">
      <UiSelect
        v-model="form.categoryId"
        :label="t('knowledge.form.category')"
        :options="categoryOptions"
        :placeholder="t('knowledge.form.noCategory')"
      />
      <UiSelect
        v-model="form.type"
        :label="t('knowledge.form.type')"
        :options="typeOptions"
        required
      />
    </div>

    <UiTextarea
      v-model="form.summary"
      :label="t('knowledge.form.summary')"
      :hint="t('knowledge.form.summaryHint')"
      :rows="3"
      :maxlength="MAX_SUMMARY_LENGTH"
    />

    <UiInput
      v-model="form.url"
      type="url"
      :label="t('knowledge.form.url')"
      :hint="t('knowledge.form.urlHint')"
      :error="errors.url"
      :required="form.type === 'link'"
    />

    <UiTabs
      v-model="bodyTab"
      :label="t('knowledge.form.bodyTabs')"
      :tabs="[
        { id: 'write', label: t('knowledge.form.write') },
        { id: 'preview', label: t('knowledge.form.preview') },
      ]"
    >
      <UiTextarea
        v-if="bodyTab === 'write'"
        v-model="form.body"
        :label="t('knowledge.form.body')"
        :hint="t('knowledge.form.bodyHint')"
        :rows="18"
      />
      <div v-else class="kb-form__preview">
        <UiMarkdown v-if="form.body.trim()" :source="form.body" />
        <p v-else class="kern-body ui-muted">{{ t('knowledge.form.previewEmpty') }}</p>
      </div>
    </UiTabs>

    <UiInput
      v-model="form.tags"
      :label="t('knowledge.form.tags')"
      :hint="t('knowledge.form.tagsHint')"
    />

    <div class="kb-form__grid">
      <UiSelect
        v-model="form.status"
        :label="t('knowledge.form.status')"
        :options="statusOptions"
        required
      />
      <UiSelect
        v-if="form.type !== 'faq'"
        v-model="form.audience"
        :label="t('knowledge.form.audience')"
        :hint="t('knowledge.form.audienceHint')"
        :options="audienceOptions"
        required
      />
      <p v-else class="kern-body kern-body--small">{{ t('knowledge.form.faqAudience') }}</p>
    </div>

    <fieldset class="kern-fieldset" :class="{ 'kern-fieldset--error': errors.links }">
      <legend class="kern-label">{{ t('knowledge.form.linksLegend') }}</legend>
      <div class="kern-hint">{{ t('knowledge.form.linksHint') }}</div>
      <p v-if="errors.links" class="kern-error" role="alert">
        <span class="kern-icon kern-icon--danger kern-icon--small" aria-hidden="true" />
        <span class="kern-body">{{ errors.links }}</span>
      </p>
      <div class="kern-fieldset__body kb-links">
        <p v-if="!form.links.length" class="kern-body ui-muted">
          {{ t('knowledge.form.noLinks') }}
        </p>
        <fieldset v-for="(link, index) in form.links" :key="index" class="kb-links__row">
          <legend class="kern-sr-only">
            {{ t('knowledge.form.linkGroup', { index: index + 1 }) }}
          </legend>
          <UiSelect
            v-model="link.dimensionKey"
            :label="t('knowledge.form.dimension')"
            :options="dimensionOptions"
            required
          />
          <UiSelect
            v-model="link.levelMin"
            :label="t('knowledge.form.levelMin')"
            :options="levelOptions"
            required
          />
          <UiSelect
            v-model="link.levelMax"
            :label="t('knowledge.form.levelMax')"
            :options="levelOptions"
            required
          />
          <UiButton variant="tertiary" icon="delete" icon-only @click="form.links.splice(index, 1)">
            {{ t('knowledge.form.removeLink', { index: index + 1 }) }}
          </UiButton>
        </fieldset>
        <div>
          <UiButton variant="secondary" size="small" icon="add" @click="addLink">
            {{ t('knowledge.form.addLink') }}
          </UiButton>
        </div>
      </div>
    </fieldset>

    <div class="ui-row">
      <UiButton type="submit" icon="save" :loading="saving">{{ t('ui.actions.save') }}</UiButton>
      <UiButton variant="secondary" :to="article ? `/wissen/${article.slug}` : '/wissen'">
        {{ t('ui.actions.cancel') }}
      </UiButton>
    </div>
  </form>
</template>
