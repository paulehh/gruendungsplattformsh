<script setup lang="ts">
import type { ImportResultDto } from '#layers/knowledge/shared/schemas'
import { MAX_IMPORT_CONTENT_LENGTH } from '#layers/knowledge/shared/schemas'

definePageMeta({ module: 'knowledge', access: 'knowledge.import.run' })

const { t } = useI18n()
const apiError = useApiError()
useHead({ title: () => t('knowledge.import.title') })

const form = reactive({ format: 'json', content: '', defaultStatus: 'draft' })
const fileId = useId()
const failure = ref<string | null>(null)
const pending = ref<'check' | 'run' | null>(null)
const preview = ref<ImportResultDto | null>(null)
const done = ref<ImportResultDto | null>(null)

const validCount = computed(() =>
  preview.value ? preview.value.created + preview.value.updated : 0,
)
const helpFields = [
  'title',
  'summary',
  'body',
  'category',
  'tags',
  'type',
  'url',
  'externalId',
  'dimension',
] as const

// A changed input invalidates the preview: what is imported must be what was checked.
watch(form, () => {
  preview.value = null
})

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  failure.value = null
  if (file.size > MAX_IMPORT_CONTENT_LENGTH) {
    failure.value = t('knowledge.import.fileTooLarge')
    return
  }
  form.format = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json'
  form.content = await file.text()
}

async function send(dryRun: boolean) {
  failure.value = null
  done.value = null
  if (!form.content.trim()) {
    failure.value = t('knowledge.import.contentRequired')
    return
  }
  pending.value = dryRun ? 'check' : 'run'
  try {
    const result = await $fetch<ImportResultDto>('/api/knowledge/import', {
      method: 'POST',
      body: { ...form, dryRun },
    })
    if (result.fileError) {
      failure.value = t(`knowledge.import.fileErrors.${result.fileError}`)
      preview.value = null
    } else if (dryRun) {
      preview.value = result
    } else {
      done.value = result
      form.content = ''
    }
  } catch (error) {
    failure.value = apiError(error)
  } finally {
    pending.value = null
  }
}
</script>

<template>
  <UiPageHeader
    :title="t('knowledge.import.title')"
    :lead="t('knowledge.import.lead')"
    back-to="/wissen"
    :back-label="t('knowledge.actions.backToList')"
  />

  <UiAlert v-if="failure" variant="danger" :title="failure" live="alert" />
  <UiAlert v-if="done" variant="success" :title="t('knowledge.import.done.title')" live="status">
    <p class="kern-body">
      {{
        t('knowledge.import.done.text', {
          created: done.created,
          updated: done.updated,
          skipped: done.skipped,
        })
      }}
    </p>
    <p>
      <NuxtLink to="/wissen" class="kern-link kern-link--no-visited-state">
        {{ t('knowledge.actions.backToList') }}
      </NuxtLink>
    </p>
  </UiAlert>

  <details class="kern-details">
    <summary class="kern-details__header">
      <span class="kern-title">{{ t('knowledge.import.help.title') }}</span>
    </summary>
    <div class="kern-details__body">
      <p class="kern-body">{{ t('knowledge.import.help.intro') }}</p>
      <ul class="kern-list kern-list--bullet">
        <li v-for="field in helpFields" :key="field" class="kern-body">
          {{ t(`knowledge.import.help.fields.${field}`) }}
        </li>
      </ul>
    </div>
  </details>

  <form class="ui-form ui-form--wide" novalidate @submit.prevent="send(true)">
    <div class="kb-form__grid">
      <UiSelect
        v-model="form.format"
        :label="t('knowledge.import.format')"
        :options="[
          { value: 'json', label: t('knowledge.import.formatJson') },
          { value: 'csv', label: t('knowledge.import.formatCsv') },
        ]"
        required
      />
      <UiSelect
        v-model="form.defaultStatus"
        :label="t('knowledge.import.defaultStatus')"
        :hint="t('knowledge.import.defaultStatusHint')"
        :options="[
          { value: 'draft', label: t('knowledge.status.draft') },
          { value: 'published', label: t('knowledge.status.published') },
        ]"
        required
      />
    </div>

    <div class="kern-form-input">
      <label class="kern-label" :for="fileId">
        {{ t('knowledge.import.file') }}
        <span class="kern-label__optional">– {{ t('ui.form.optional') }}</span>
      </label>
      <div :id="`${fileId}-hint`" class="kern-hint">{{ t('knowledge.import.fileHint') }}</div>
      <input
        :id="fileId"
        class="kern-form-input__input"
        type="file"
        accept=".json,.csv,application/json,text/csv"
        :aria-describedby="`${fileId}-hint`"
        @change="onFile"
      />
    </div>

    <UiTextarea
      v-model="form.content"
      class="kb-import__content"
      :label="t('knowledge.import.content')"
      :hint="t('knowledge.import.contentHint')"
      :rows="10"
      required
    />

    <div class="ui-row">
      <UiButton type="submit" icon="check" :loading="pending === 'check'">{{
        t('knowledge.import.check')
      }}</UiButton>
    </div>
  </form>

  <UiCard v-if="preview" :title="t('knowledge.import.preview.title')" :level="2">
    <p class="kern-body" role="status">
      {{
        t('knowledge.import.preview.summary', {
          create: preview.created,
          update: preview.updated,
          skip: preview.skipped,
        })
      }}
    </p>
    <div class="ui-table-wrap">
      <table class="kern-table kern-table--small">
        <caption class="kern-sr-only">
          {{
            t('knowledge.import.preview.caption')
          }}
        </caption>
        <thead class="kern-table__head">
          <tr class="kern-table__row">
            <th scope="col" class="kern-table__header kern-table__header--numeric">
              {{ t('knowledge.import.preview.row') }}
            </th>
            <th scope="col" class="kern-table__header">
              {{ t('knowledge.import.preview.articleTitle') }}
            </th>
            <th scope="col" class="kern-table__header">
              {{ t('knowledge.import.preview.category') }}
            </th>
            <th scope="col" class="kern-table__header">
              {{ t('knowledge.import.preview.externalId') }}
            </th>
            <th scope="col" class="kern-table__header">
              {{ t('knowledge.import.preview.action') }}
            </th>
            <th scope="col" class="kern-table__header">
              {{ t('knowledge.import.preview.notes') }}
            </th>
          </tr>
        </thead>
        <tbody class="kern-table__body">
          <tr v-for="row in preview.rows" :key="row.row" class="kern-table__row">
            <td class="kern-table__cell kern-table__cell--numeric">{{ row.row }}</td>
            <th scope="row" class="kern-table__cell">
              {{ row.title || t('knowledge.import.preview.noTitle') }}
            </th>
            <td class="kern-table__cell">
              {{ row.category ?? '–' }}
              <UiBadge v-if="row.categoryIsNew" variant="info">{{
                t('knowledge.import.preview.categoryNew')
              }}</UiBadge>
            </td>
            <td class="kern-table__cell">{{ row.externalId ?? '–' }}</td>
            <td class="kern-table__cell">
              <UiBadge
                :variant="
                  row.action === 'skip' ? 'danger' : row.action === 'update' ? 'info' : 'success'
                "
              >
                {{ t(`knowledge.import.action.${row.action}`) }}
              </UiBadge>
            </td>
            <td class="kern-table__cell">
              <ul v-if="row.errors.length" class="kb-import__errors">
                <li v-for="code in row.errors" :key="code" class="kern-body kern-body--small">
                  {{ t(`knowledge.import.errors.${code}`) }}
                </li>
              </ul>
              <span v-else class="kern-body kern-body--small ui-muted">{{
                t('knowledge.import.preview.ok')
              }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <template #footer>
      <UiButton
        icon="upload"
        :disabled="validCount === 0"
        :loading="pending === 'run'"
        @click="send(false)"
      >
        {{ t('knowledge.import.run', { count: validCount }, validCount) }}
      </UiButton>
    </template>
  </UiCard>
</template>
