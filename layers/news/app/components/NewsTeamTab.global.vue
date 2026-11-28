<script setup lang="ts">
import type { SharedNewsDto } from '#layers/news/shared/schemas'

/** Team detail tab: funding hints the advisory team forwarded to this team. */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { can, canAccess } = usePermissions()

const { data: items, refresh } = await useFetch<SharedNewsDto[]>('/api/news/shared', {
  query: { teamId: props.teamId },
  default: () => [],
})
const removable = computed(() => can('news.item.manage', { teamId: props.teamId }))
const removing = ref<string | null>(null)

async function remove(item: SharedNewsDto) {
  removing.value = item.id
  try {
    await $fetch(`/api/news/shares/${item.id}`, { method: 'DELETE' })
    toast.success(t('news.share.removed', { team: item.teamName }))
    await refresh()
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    removing.value = null
  }
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <p class="kern-body">{{ t('news.teamTab.lead') }}</p>
    <UiEmptyState v-if="items.length === 0" icon="newspaper" :title="t('news.teamTab.empty.title')">
      <p>{{ t('news.teamTab.empty.text') }}</p>
      <p v-if="canAccess('news.item.read')">
        <NuxtLink to="/news?status=curated" class="kern-link">{{
          t('news.teamTab.toNews')
        }}</NuxtLink>
      </p>
    </UiEmptyState>
    <NewsSharedList
      v-else
      :items="items"
      :level="3"
      :removable="removable"
      :removing="removing"
      @remove="remove"
    />
  </div>
</template>
