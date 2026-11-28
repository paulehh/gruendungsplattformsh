<script setup lang="ts">
import type { CalendarFeedCreatedDto, CalendarFeedStatusDto } from '#layers/crm/shared/schemas'

/**
 * Personal calendar subscription (iCal). The link is shown once right after
 * it was created – only its hash is stored on the server.
 */
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()

const { data: status, refresh } = await useFetch<CalendarFeedStatusDto>('/api/crm/calendar/feed', {
  default: () => ({ active: false, createdAt: null, lastUsedAt: null }),
})
const createdUrl = ref<string | null>(null)
const busy = ref(false)

async function create() {
  busy.value = true
  try {
    const created = await $fetch<CalendarFeedCreatedDto>('/api/crm/calendar/feed', {
      method: 'POST',
    })
    createdUrl.value = created.url
    await refresh()
    toast.success(t('crm.feed.created'))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    busy.value = false
  }
}

async function revoke() {
  busy.value = true
  try {
    await $fetch('/api/crm/calendar/feed', { method: 'DELETE' })
    createdUrl.value = null
    await refresh()
    toast.success(t('crm.feed.revoked'))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    busy.value = false
  }
}

async function copy() {
  if (!createdUrl.value) return
  try {
    await navigator.clipboard.writeText(createdUrl.value)
    toast.success(t('crm.feed.copied'))
  } catch {
    toast.error(t('crm.feed.copyFailed'))
  }
}
</script>

<template>
  <UiCard :title="t('crm.feed.title')">
    <div class="ui-stack">
      <p class="kern-body">{{ t('crm.feed.lead') }}</p>
      <UiAlert variant="info" :title="t('crm.feed.privacyTitle')">
        <p class="kern-body">{{ t('crm.feed.privacy') }}</p>
      </UiAlert>

      <p class="kern-body" aria-live="polite">
        <template v-if="status.active && status.createdAt">
          {{ t('crm.feed.active', { date: format.date(status.createdAt) }) }}
          {{
            status.lastUsedAt
              ? t('crm.feed.lastUsed', { date: format.dateTime(status.lastUsedAt) })
              : t('crm.feed.neverUsed')
          }}
        </template>
        <template v-else>{{ t('crm.feed.inactive') }}</template>
      </p>

      <div v-if="createdUrl" class="ui-stack ui-stack--sm crm-feed__url">
        <UiInput
          :model-value="createdUrl"
          :label="t('crm.feed.url')"
          :hint="t('crm.feed.urlHint')"
          readonly
          hide-optional
        />
        <div>
          <UiButton variant="secondary" icon="content-copy" @click="copy">
            {{ t('crm.feed.copy') }}
          </UiButton>
        </div>
      </div>

      <div class="ui-row">
        <UiButton
          :variant="status.active ? 'secondary' : 'primary'"
          icon="link"
          :loading="busy"
          @click="create"
        >
          {{ status.active ? t('crm.feed.renew') : t('crm.feed.create') }}
        </UiButton>
        <UiButton
          v-if="status.active"
          variant="tertiary"
          icon="delete"
          :disabled="busy"
          @click="revoke"
        >
          {{ t('crm.feed.revoke') }}
        </UiButton>
      </div>
      <p v-if="status.active" class="kern-body kern-body--small ui-muted">
        {{ t('crm.feed.renewHint') }}
      </p>
    </div>
  </UiCard>
</template>
