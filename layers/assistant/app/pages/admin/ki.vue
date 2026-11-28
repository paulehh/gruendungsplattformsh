<script setup lang="ts">
import type { DataClass, EmbeddingChoice, ProviderId } from '#layers/assistant/shared/data-policy'
import { DATA_CLASSES, EMBEDDING_OFF } from '#layers/assistant/shared/data-policy'
import type { AiAuditEntryDto, AiSettingsDto } from '#layers/assistant/shared/types'

definePageMeta({ module: 'assistant', access: 'assistant.settings.manage' })

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
useHead({ title: () => t('assistant.settings.title') })

const { data: settings, refresh } = await useFetch<AiSettingsDto>('/api/assistant/settings')
if (!settings.value) throw createError({ statusCode: 404, fatal: true })

const form = reactive({
  providerId: settings.value.providerId as ProviderId,
  embeddingProviderId: settings.value.embedding.choice as EmbeddingChoice,
  pseudonymize: settings.value.pseudonymize,
  matrix: JSON.parse(JSON.stringify(settings.value.matrix)) as AiSettingsDto['matrix'],
})
const saving = ref(false)
const failure = ref<string | null>(null)

const providers = computed(() => settings.value?.providers ?? [])
const providerOptions = computed(() =>
  providers.value.map((provider) => ({
    value: provider.id,
    label: `${t(`assistant.provider.name.${provider.id}`)}${provider.configured ? '' : ` – ${t('assistant.settings.notConfigured')}`}`,
    disabled: !provider.configured,
  })),
)

const embeddingOptions = computed(() => [
  { value: EMBEDDING_OFF, label: t('assistant.settings.embedding.off') },
  ...(settings.value?.embedding.providers ?? []).map((provider) => ({
    value: provider.id,
    label: [
      t(`assistant.provider.name.${provider.id}`),
      provider.configured && provider.model ? provider.model : '',
      provider.configured ? '' : t('assistant.settings.notConfigured'),
    ]
      .filter(Boolean)
      .join(' – '),
    disabled: !provider.configured,
  })),
])
const coverage = computed(() => settings.value?.embedding.coverage ?? null)

// Indexing runs in the background; the page looks again for a short while.
const reindexing = ref(false)
async function reindex() {
  reindexing.value = true
  try {
    await $fetch('/api/assistant/settings/reindex', { method: 'POST' })
    toast.success(t('assistant.settings.embedding.queued'))
    for (let attempt = 0; attempt < 15; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 2000))
      await refresh()
      const current = settings.value?.embedding.coverage
      if (!current || current.embedded >= current.total) break
    }
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    reindexing.value = false
  }
}

function toggle(providerId: ProviderId, dataClass: DataClass, allowed: boolean) {
  form.matrix[providerId][dataClass] = allowed
}

async function save() {
  saving.value = true
  failure.value = null
  try {
    settings.value = await $fetch<AiSettingsDto>('/api/assistant/settings', {
      method: 'PUT',
      body: form,
    })
    toast.success(t('ui.saved'))
  } catch (error) {
    failure.value = apiError(error)
  } finally {
    saving.value = false
  }
}

const page = ref(1)
const { data: audit } = await useFetch<{ items: AiAuditEntryDto[]; total: number }>(
  '/api/assistant/audit',
  {
    query: { page },
    default: () => ({ items: [], total: 0 }),
  },
)
const classNames = (classes: string[]) =>
  classes.length
    ? classes.map((dataClass) => t(`assistant.dataClass.${dataClass}.name`)).join(', ')
    : '–'
</script>

<template>
  <UiPageHeader :title="t('assistant.settings.title')" :lead="t('assistant.settings.lead')" />
  <UiAlert v-if="failure" variant="danger" :title="failure" live="alert" />

  <form class="ui-stack ui-stack--lg" novalidate @submit.prevent="save">
    <UiCard
      :title="t('assistant.settings.provider.title')"
      :subline="t('assistant.settings.provider.text')"
    >
      <div class="ui-form">
        <UiSelect
          v-model="form.providerId"
          :label="t('assistant.settings.provider.label')"
          :options="providerOptions"
          required
        />
        <p class="kern-body kern-body--small ui-muted">
          {{ t('assistant.settings.provider.permitted') }}
        </p>
      </div>
    </UiCard>

    <UiCard
      :title="t('assistant.settings.pseudonymize.title')"
      :subline="t('assistant.settings.pseudonymize.text')"
    >
      <UiCheckbox
        v-model="form.pseudonymize"
        :label="t('assistant.settings.pseudonymize.label')"
        :hint="t('assistant.settings.pseudonymize.hint')"
      />
    </UiCard>

    <UiCard
      :title="t('assistant.settings.embedding.title')"
      :subline="t('assistant.settings.embedding.text')"
    >
      <div class="ui-form">
        <UiSelect
          v-model="form.embeddingProviderId"
          :label="t('assistant.settings.embedding.label')"
          :hint="t('assistant.settings.embedding.hint')"
          :options="embeddingOptions"
          required
        />
        <template v-if="coverage">
          <p class="kern-body" role="status">
            {{
              t('assistant.settings.embedding.coverage', {
                embedded: coverage.embedded,
                total: coverage.total,
              })
            }}
          </p>
          <p v-if="!settings?.embedding.jobsRunning" class="kern-body kern-body--small ui-muted">
            {{ t('assistant.settings.embedding.noJobs') }}
          </p>
          <div class="ui-row">
            <UiButton
              variant="secondary"
              icon="refresh"
              :loading="reindexing"
              :disabled="!settings?.embedding.jobsRunning"
              @click="reindex"
            >
              {{ t('assistant.settings.embedding.reindex') }}
            </UiButton>
          </div>
        </template>
        <p v-else class="kern-body kern-body--small ui-muted">
          {{ t('assistant.settings.embedding.inactive') }}
        </p>
      </div>
    </UiCard>

    <UiCard
      :title="t('assistant.settings.matrix.title')"
      :subline="t('assistant.settings.matrix.text')"
    >
      <div class="ui-table-wrap">
        <table class="kern-table">
          <caption class="kern-sr-only">
            {{
              t('assistant.settings.matrix.caption')
            }}
          </caption>
          <thead class="kern-table__head">
            <tr class="kern-table__row">
              <th scope="col" class="kern-table__header">
                {{ t('assistant.settings.matrix.dataClass') }}
              </th>
              <th
                v-for="provider in providers"
                :key="provider.id"
                scope="col"
                class="kern-table__header"
              >
                {{ t(`assistant.provider.name.${provider.id}`) }}
                <br />
                <span class="kern-body kern-body--small ui-muted">
                  {{
                    provider.external
                      ? t('assistant.provider.external')
                      : t('assistant.provider.internal')
                  }}
                </span>
              </th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr v-for="dataClass in DATA_CLASSES" :key="dataClass" class="kern-table__row">
              <th scope="row" class="kern-table__cell">
                {{ t(`assistant.dataClass.${dataClass}.name`) }}
                <br />
                <span class="kern-body kern-body--small ui-muted">{{
                  t(`assistant.dataClass.${dataClass}.hint`)
                }}</span>
              </th>
              <td v-for="provider in providers" :key="provider.id" class="kern-table__cell">
                <UiCheckbox
                  :model-value="form.matrix[provider.id][dataClass]"
                  :label="
                    t('assistant.settings.matrix.allow', {
                      dataClass: t(`assistant.dataClass.${dataClass}.name`),
                      provider: t(`assistant.provider.name.${provider.id}`),
                    })
                  "
                  class="as-matrix__check"
                  @update:model-value="toggle(provider.id, dataClass, $event)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="kern-body kern-body--small ui-muted">
        {{ t('assistant.settings.matrix.consentNote') }}
      </p>
      <template #footer>
        <UiButton type="submit" icon="save" :loading="saving">{{ t('ui.actions.save') }}</UiButton>
      </template>
    </UiCard>
  </form>

  <UiCard :title="t('assistant.audit.title')" :subline="t('assistant.audit.text')">
    <UiEmptyState
      v-if="audit.items.length === 0"
      icon="history"
      :title="t('assistant.audit.empty.title')"
      :level="3"
    >
      <p>{{ t('assistant.audit.empty.text') }}</p>
    </UiEmptyState>
    <template v-else>
      <div class="ui-table-wrap">
        <table class="kern-table kern-table--small">
          <caption class="kern-sr-only">
            {{
              t('assistant.audit.title')
            }}
          </caption>
          <thead class="kern-table__head">
            <tr class="kern-table__row">
              <th scope="col" class="kern-table__header">{{ t('assistant.audit.time') }}</th>
              <th scope="col" class="kern-table__header">{{ t('assistant.audit.user') }}</th>
              <th scope="col" class="kern-table__header">{{ t('assistant.audit.purpose') }}</th>
              <th scope="col" class="kern-table__header">{{ t('assistant.audit.provider') }}</th>
              <th scope="col" class="kern-table__header">{{ t('assistant.audit.sent') }}</th>
              <th scope="col" class="kern-table__header">{{ t('assistant.audit.withheld') }}</th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('assistant.audit.records') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('assistant.audit.tokens') }}
              </th>
              <th scope="col" class="kern-table__header">{{ t('assistant.audit.status') }}</th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr v-for="entry in audit.items" :key="entry.id" class="kern-table__row">
              <td class="kern-table__cell ui-nowrap">{{ format.dateTime(entry.createdAt) }}</td>
              <td class="kern-table__cell">{{ entry.userName ?? '–' }}</td>
              <td class="kern-table__cell">{{ t(`assistant.audit.purposes.${entry.purpose}`) }}</td>
              <td class="kern-table__cell">
                {{ t(`assistant.provider.name.${entry.providerId}`) }}
                <span class="kern-body kern-body--small ui-muted">
                  ({{
                    entry.external
                      ? t('assistant.provider.external')
                      : t('assistant.provider.internal')
                  }})
                </span>
              </td>
              <td class="kern-table__cell">{{ classNames(entry.dataClasses) }}</td>
              <td class="kern-table__cell">{{ classNames(entry.blockedDataClasses) }}</td>
              <td class="kern-table__cell kern-table__cell--numeric">{{ entry.recordCount }}</td>
              <td class="kern-table__cell kern-table__cell--numeric">
                {{ entry.inputTokens ?? '–' }} / {{ entry.outputTokens ?? '–' }}
              </td>
              <td class="kern-table__cell">
                <UiBadge :variant="entry.status === 'ok' ? 'success' : 'warning'">
                  {{ t(`assistant.audit.statuses.${entry.status}`) }}
                </UiBadge>
                <UiBadge v-if="entry.escalated" variant="info">{{
                  t('assistant.audit.escalated')
                }}</UiBadge>
                <UiBadge v-if="entry.pseudonymized" variant="neutral">{{
                  t('assistant.audit.pseudonymized')
                }}</UiBadge>
                <UiBadge v-if="entry.consentWaived" variant="neutral">{{
                  t('assistant.audit.consentWaived')
                }}</UiBadge>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <UiPagination v-model:page="page" :page-size="25" :total="audit.total" />
    </template>
  </UiCard>
</template>
