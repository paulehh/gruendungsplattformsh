<script setup lang="ts">
import type { PlatformStateDto } from '#layers/platform/shared/schemas'

/**
 * Restoring a complete backup on the new server (M14). Only a new, empty
 * installation with MIGRATION_IMPORT_TOKEN accepts it; the server checks
 * both. The file goes up as the raw request body, so it is not held in memory.
 */
definePageMeta({ layout: 'auth', public: true })

const { t } = useI18n()
const apiError = useApiError()
useHead({ title: () => t('platform.migration.import.title') })

const { data: state } = await useFetch<PlatformStateDto>('/api/platform/state', {
  default: () => ({ maintenance: false, importAvailable: false }),
})

const fileId = useId()
const file = ref<File | null>(null)
const token = ref('')
const passphrase = ref('')
const errors = reactive<{ file: string | null; token: string | null; passphrase: string | null }>({
  file: null,
  token: null,
  passphrase: null,
})
const formError = ref<string | null>(null)
const running = ref(false)
const done = ref<{ files: number } | null>(null)

function onFile(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null
}

async function submit() {
  errors.file = file.value ? null : t('platform.migration.import.fileMissing')
  errors.token = token.value.trim() ? null : t('platform.migration.import.tokenMissing')
  errors.passphrase = passphrase.value ? null : t('platform.migration.import.passphraseMissing')
  if (errors.file || errors.token || errors.passphrase) return
  formError.value = null
  running.value = true
  try {
    done.value = await $fetch<{ files: number }>('/api/platform/import', {
      method: 'PUT',
      body: file.value!,
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Migration-Token': token.value.trim(),
        'X-Migration-Passphrase': encodeURIComponent(passphrase.value),
      },
    })
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    running.value = false
  }
}
</script>

<template>
  <div class="ui-stack">
    <h1 class="kern-heading-large">{{ t('platform.migration.import.title') }}</h1>

    <template v-if="done">
      <UiAlert variant="success" :title="t('platform.migration.import.doneTitle')" live="status">
        <p class="kern-body">
          {{ t('platform.migration.import.doneText', { files: done.files }) }}
        </p>
      </UiAlert>
      <div>
        <UiButton to="/login">{{ t('platform.migration.import.toLogin') }}</UiButton>
      </div>
    </template>

    <template v-else-if="!state.importAvailable">
      <UiAlert variant="info" :title="t('platform.migration.import.unavailableTitle')">
        <p class="kern-body">{{ t('platform.migration.import.unavailableText') }}</p>
      </UiAlert>
      <div>
        <UiButton variant="secondary" to="/login">
          {{ t('platform.migration.import.toLogin') }}
        </UiButton>
      </div>
    </template>

    <template v-else>
      <p class="kern-body">{{ t('platform.migration.import.lead') }}</p>
      <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
      <form class="ui-form" novalidate @submit.prevent="submit">
        <div
          class="kern-form-input platform-import__file"
          :class="{ 'kern-form-input--error': errors.file }"
        >
          <label class="kern-label" :for="fileId">{{ t('platform.migration.import.file') }}</label>
          <div :id="`${fileId}-hint`" class="kern-hint">
            {{ t('platform.migration.import.fileHint') }}
          </div>
          <input
            :id="fileId"
            class="kern-form-input__input"
            type="file"
            accept=".gpmig"
            required
            :aria-describedby="errors.file ? `${fileId}-hint ${fileId}-error` : `${fileId}-hint`"
            :aria-invalid="errors.file ? 'true' : undefined"
            @change="onFile"
          />
          <p v-if="errors.file" :id="`${fileId}-error`" class="kern-error" role="alert">
            <span class="kern-icon kern-icon--danger kern-icon--small" aria-hidden="true" />
            <span class="kern-body">{{ errors.file }}</span>
          </p>
        </div>
        <UiInput
          v-model="token"
          type="password"
          autocomplete="off"
          required
          :label="t('platform.migration.import.token')"
          :hint="t('platform.migration.import.tokenHint')"
          :error="errors.token"
        />
        <UiInput
          v-model="passphrase"
          type="password"
          autocomplete="off"
          required
          :label="t('platform.migration.import.passphrase')"
          :error="errors.passphrase"
        />
        <p v-if="running" class="kern-body" role="status">
          {{ t('platform.migration.import.running') }}
        </p>
        <div>
          <UiButton type="submit" icon="upload" :loading="running">
            {{ t('platform.migration.import.submit') }}
          </UiButton>
        </div>
      </form>
    </template>
  </div>
</template>
