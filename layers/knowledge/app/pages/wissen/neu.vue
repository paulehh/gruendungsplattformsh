<script setup lang="ts">
definePageMeta({ module: 'knowledge', access: 'knowledge.article.manage' })

const { t } = useI18n()
useHead({ title: () => t('knowledge.form.createTitle') })
</script>

<template>
  <UiPageHeader
    :title="t('knowledge.form.createTitle')"
    :lead="t('knowledge.form.createLead')"
    back-to="/wissen"
    :back-label="t('knowledge.actions.backToList')"
  />
  <KnowledgeArticleForm />
</template>
