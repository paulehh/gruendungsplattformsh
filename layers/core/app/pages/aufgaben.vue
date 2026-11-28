<script setup lang="ts">
definePageMeta({ access: 'core.task.read' })

const { t } = useI18n()
const { isAdvisoryTeam } = usePermissions()
useHead({ title: () => t('core.tasks.title') })
</script>

<template>
  <UiPageHeader
    :title="t('core.tasks.title')"
    :lead="isAdvisoryTeam ? t('core.tasks.leadAdvisory') : t('core.tasks.leadFounder')"
  />
  <TaskList />
</template>
