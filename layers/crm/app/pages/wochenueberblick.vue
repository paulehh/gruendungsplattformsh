<script setup lang="ts">
import type { DigestDto } from '#layers/crm/shared/digest'

/** Weekly digest of the advisory team (H8): the page behind the Monday e-mail. */
definePageMeta({ module: 'crm', access: 'crm.digest.read' })

const { t, te } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { reasonLabel } = useCrmFormat()
useHead({ title: () => t('crm.digest.title') })

const { data: digest, refresh } = await useFetch<DigestDto>('/api/crm/digest')

const day = (key: string) => format.date(`${key}T12:00:00`)

function kindLabel(kind: string, n: number): string {
  const key = `crm.digest.kinds.${kind}`
  return te(key) ? t(key, { n }, n) : `${kind}: ${n}`
}

const saving = ref(false)
async function setSubscribed(subscribed: boolean) {
  saving.value = true
  try {
    await $fetch('/api/crm/digest/subscription', { method: 'PUT', body: { subscribed } })
    toast.success(subscribed ? t('crm.digest.mail.on') : t('crm.digest.mail.off'))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    saving.value = false
  }
  await refresh()
}
</script>

<template>
  <UiPageHeader :title="t('crm.digest.title')" :lead="t('crm.digest.lead')" />

  <template v-if="digest">
    <p class="kern-body ui-muted">
      {{ t('crm.digest.period', { since: day(digest.since), today: day(digest.today) }) }}
    </p>

    <div class="crm-digest">
      <UiCard :title="t('crm.digest.progress.title')">
        <ul v-if="digest.progress.length" class="ui-plain-list ui-divided crm-digest__list">
          <li v-for="entry in digest.progress" :key="entry.teamId">
            <NuxtLink :to="`/teams/${entry.teamId}`" class="kern-link">{{
              entry.teamName
            }}</NuxtLink>
            <p class="kern-body">
              {{ entry.items.map((item) => kindLabel(item.kind, item.count)).join(', ') }}
            </p>
          </li>
        </ul>
        <p v-else class="kern-body ui-muted">{{ t('crm.digest.progress.empty') }}</p>
      </UiCard>

      <UiCard :title="t('crm.digest.standstill.title')">
        <ul v-if="digest.standstill.length" class="ui-plain-list ui-divided crm-digest__list">
          <li v-for="entry in digest.standstill" :key="entry.teamId">
            <NuxtLink :to="`/teams/${entry.teamId}`" class="kern-link">{{
              entry.teamName
            }}</NuxtLink>
            <p class="kern-body">
              {{
                entry.lastActivity
                  ? t('crm.digest.standstill.since', {
                      date: day(entry.lastActivity),
                      days: entry.days ?? 0,
                    })
                  : t('crm.digest.standstill.never')
              }}
            </p>
          </li>
        </ul>
        <p v-else class="kern-body ui-muted">{{ t('crm.digest.standstill.empty') }}</p>
      </UiCard>

      <UiCard :title="t('crm.digest.requests.title')">
        <template #header>
          <UiButton v-if="digest.requests.length" to="/anfragen" variant="secondary" size="small">
            {{ t('crm.digest.requests.open') }}
          </UiButton>
        </template>
        <ul v-if="digest.requests.length" class="ui-plain-list ui-divided crm-digest__list">
          <li v-for="request in digest.requests" :key="request.id">
            <NuxtLink :to="`/teams/${request.teamId}`" class="kern-link">{{
              request.teamName
            }}</NuxtLink>
            <p class="kern-body">
              {{
                t(request.days > 0 ? 'crm.digest.requests.line' : 'crm.digest.requests.lineToday', {
                  reason: reasonLabel(request.reason),
                  status: t(`crm.consultations.status.${request.status}`),
                  days: request.days,
                })
              }}
            </p>
          </li>
        </ul>
        <p v-else class="kern-body ui-muted">{{ t('crm.digest.requests.empty') }}</p>
      </UiCard>

      <UiCard :title="t('crm.digest.upcoming.title')">
        <ul v-if="digest.upcoming.length" class="ui-plain-list ui-divided crm-digest__list">
          <li v-for="entry in digest.upcoming" :key="entry.id">
            <p class="kern-body">
              <UiIcon :name="entry.kind === 'deadline' ? 'gavel' : 'calendar-month'" size="sm" />
              <strong>{{ day(entry.day) }}</strong>
              · {{ t(`crm.digest.upcoming.${entry.kind}`) }}:
              <NuxtLink :to="entry.to" class="kern-link">{{ entry.title }}</NuxtLink>
              ({{ entry.teamName }})
            </p>
          </li>
        </ul>
        <p v-else class="kern-body ui-muted">{{ t('crm.digest.upcoming.empty') }}</p>
      </UiCard>
    </div>

    <UiCard :title="t('crm.digest.mail.title')">
      <UiCheckbox
        :model-value="digest.subscribed"
        :label="t('crm.digest.mail.label')"
        :hint="t('crm.digest.mail.hint')"
        :disabled="saving"
        @update:model-value="setSubscribed($event)"
      />
    </UiCard>
  </template>
</template>
