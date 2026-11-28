<script setup lang="ts">
import type { ArticleDetailDto } from '#layers/knowledge/shared/schemas'

definePageMeta({ module: 'knowledge', access: 'knowledge.article.manage' })

const { t } = useI18n()
const route = useRoute()
useHead({ title: () => t('knowledge.form.editTitle') })

const { data: article, error } = await useFetch<ArticleDetailDto>(
  () => `/api/knowledge/articles/${encodeURIComponent(String(route.params.slug))}`,
)
if (error.value || !article.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: 'article_not_found',
    fatal: true,
  })
}
</script>

<template>
  <template v-if="article">
    <UiPageHeader
      :title="t('knowledge.form.editTitle')"
      :lead="article.title"
      :back-to="`/wissen/${article.slug}`"
      :back-label="t('knowledge.actions.backToArticle')"
    />
    <KnowledgeArticleForm :article="article" />
  </template>
</template>
