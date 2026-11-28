<script setup lang="ts">
const { t } = useI18n()
const { session } = useSession()
const { isAdvisoryTeam } = usePermissions()
const { dashboardWidgets } = useNavigation()

useHead({ title: () => t('core.nav.dashboard') })
const firstName = computed(() => session.value?.user.name.split(' ')[0] ?? '')
</script>

<template>
  <UiPageHeader
    :title="t('ui.dashboard.greeting', { name: firstName })"
    :lead="isAdvisoryTeam ? t('ui.dashboard.leadAdvisory') : t('ui.dashboard.leadFounder')"
  />
  <div v-if="dashboardWidgets.length" class="ui-grid ui-grid--2">
    <component :is="widget.component" v-for="widget in dashboardWidgets" :key="widget.id" />
  </div>
  <UiEmptyState v-else :title="t('ui.dashboard.empty.title')">
    <p>{{ t('ui.dashboard.empty.text') }}</p>
  </UiEmptyState>
</template>
