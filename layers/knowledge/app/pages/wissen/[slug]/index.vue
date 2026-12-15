<script setup lang="ts">
import type { ArticleDetailDto } from '#layers/knowledge/shared/schemas'
import { isHttpUrl } from '#layers/knowledge/shared/schemas'

definePageMeta({ module: 'knowledge', access: 'knowledge.article.read' })

const { t } = useI18n()
const route = useRoute()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { canAccess } = usePermissions()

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
useHead({ title: () => article.value?.title ?? t('knowledge.title') })

const canManage = computed(() => canAccess('knowledge.article.manage'))
/** Only http(s) links are ever rendered as a link. */
const externalUrl = computed(() =>
  article.value?.url && isHttpUrl(article.value.url) ? article.value.url : null,
)
const deleting = ref(false)
/** Entries of the cheat sheet (D9) lead back to it. */
const backTo = computed(() => (article.value?.type === 'faq' ? '/wissen/spickzettel' : '/wissen'))

async function remove() {
  if (!article.value) return
  if (!window.confirm(t('knowledge.article.deleteConfirm', { title: article.value.title }))) return
  deleting.value = true
  try {
    await $fetch(`/api/knowledge/articles/${article.value.id}`, { method: 'DELETE' })
    toast.success(t('knowledge.article.deleted'))
    await navigateTo(backTo.value)
  } catch (failure) {
    toast.error(apiError(failure))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <template v-if="article">
    <UiPageHeader
      :title="article.title"
      :back-to="backTo"
      :back-label="
        article.type === 'faq' ? t('knowledge.faq.backToList') : t('knowledge.actions.backToList')
      "
    >
      <template v-if="canManage" #actions>
        <UiButton variant="secondary" icon="edit" :to="`/wissen/${article.slug}/bearbeiten`">
          {{ t('knowledge.actions.edit') }}
        </UiButton>
        <UiButton variant="tertiary" icon="delete" :loading="deleting" @click="remove">
          {{ t('knowledge.actions.delete') }}
        </UiButton>
      </template>
    </UiPageHeader>

    <UiAlert
      v-if="article.status === 'draft'"
      variant="warning"
      :title="t('knowledge.article.draftNotice.title')"
    >
      <p class="kern-body">{{ t('knowledge.article.draftNotice.text') }}</p>
    </UiAlert>
    <UiAlert
      v-if="article.audience === 'advisors'"
      variant="info"
      :title="t('knowledge.article.advisorsNotice.title')"
    >
      <p class="kern-body">{{ t('knowledge.article.advisorsNotice.text') }}</p>
    </UiAlert>

    <div class="kb-article">
      <article class="kb-article__body ui-stack">
        <KnowledgeArticleBadges :article="article" />
        <p v-if="article.summary" class="kern-body kb-article__summary">{{ article.summary }}</p>
        <p v-if="externalUrl">
          <a :href="externalUrl" class="kern-link" target="_blank" rel="noopener noreferrer">
            <UiIcon name="open-in-new" size="sm" />
            {{ t('knowledge.actions.openLink') }}
            <span class="kern-sr-only">{{ t('knowledge.actions.newTab') }}</span>
          </a>
        </p>
        <UiMarkdown v-if="article.body" :source="article.body" />
        <p v-else-if="!externalUrl" class="kern-body ui-muted">
          {{ t('knowledge.article.emptyBody') }}
        </p>
      </article>

      <aside class="kb-article__aside">
        <UiCard :title="t('knowledge.links.title')" :level="2">
          <KnowledgeLinkBadges v-if="article.links.length" :links="article.links" />
          <p v-else class="kern-body ui-muted">{{ t('knowledge.links.none') }}</p>
        </UiCard>
        <UiCard :level="2">
          <dl class="kb-meta">
            <div v-if="article.categoryName">
              <dt>{{ t('knowledge.article.category') }}</dt>
              <dd class="kern-body">{{ article.categoryName }}</dd>
            </div>
            <div v-if="article.tags.length">
              <dt>{{ t('knowledge.article.tags') }}</dt>
              <dd class="ui-row">
                <NuxtLink
                  v-for="tag in article.tags"
                  :key="tag"
                  :to="{ path: '/wissen', query: { schlagwort: tag } }"
                  class="kern-link kern-link--no-visited-state kb-tag"
                >
                  #{{ tag }}
                </NuxtLink>
              </dd>
            </div>
            <div>
              <dt>{{ t('knowledge.article.updated') }}</dt>
              <dd class="kern-body">{{ format.date(article.updatedAt) }}</dd>
            </div>
            <template v-if="canManage">
              <div>
                <dt>{{ t('knowledge.article.source') }}</dt>
                <dd class="kern-body">{{ t(`knowledge.source.${article.source}`) }}</dd>
              </div>
              <div v-if="article.externalId">
                <dt>{{ t('knowledge.article.externalId') }}</dt>
                <dd class="kern-body">{{ article.externalId }}</dd>
              </div>
            </template>
          </dl>
        </UiCard>
      </aside>
    </div>
  </template>
</template>
