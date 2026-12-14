<script setup lang="ts">
import type { MaintenanceDto } from '#layers/platform/shared/schemas'
import { MIGRATION_PASSPHRASE_MIN } from '#layers/platform/shared/schemas'

/**
 * Moving the platform (M14): maintenance mode, the complete backup as a
 * download and what to do on the new server. The download is a plain form
 * post, so the file streams to disk instead of into memory.
 */
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()

const { data: state, refresh } = await useFetch<MaintenanceDto>('/api/platform/maintenance', {
  default: () => ({ maintenance: false, since: null }),
})
const switching = ref(false)

async function toggle() {
  switching.value = true
  try {
    const enabled = !state.value.maintenance
    await $fetch('/api/platform/maintenance', { method: 'PUT', body: { enabled } })
    await refresh()
    toast.success(
      t(
        enabled
          ? 'platform.migration.maintenance.switchedOn'
          : 'platform.migration.maintenance.switchedOff',
      ),
    )
    emit('changed')
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    switching.value = false
  }
}

const passphrase = ref('')
const repeat = ref('')
const errors = reactive<{ passphrase: string | null; repeat: string | null }>({
  passphrase: null,
  repeat: null,
})
const formId = useId()

function onExport(event: Event) {
  errors.passphrase =
    passphrase.value.length < MIGRATION_PASSPHRASE_MIN
      ? t('platform.migration.export.tooShort', { min: MIGRATION_PASSPHRASE_MIN })
      : null
  errors.repeat =
    !errors.passphrase && repeat.value !== passphrase.value
      ? t('platform.migration.export.mismatch')
      : null
  if (errors.passphrase || errors.repeat) {
    event.preventDefault()
    return
  }
  toast.success(t('platform.migration.export.started'))
  // The form posts natively; refresh the protocol once the download is under way.
  setTimeout(() => emit('changed'), 3000)
}
</script>

<template>
  <section class="platform-section" aria-labelledby="platform-migration-heading">
    <h2 id="platform-migration-heading" class="kern-heading-medium">
      {{ t('platform.migration.heading') }}
    </h2>
    <p class="kern-body">{{ t('platform.migration.lead') }}</p>

    <h3 class="kern-heading-small">{{ t('platform.migration.maintenance.heading') }}</h3>
    <p class="kern-body">{{ t('platform.migration.maintenance.text') }}</p>
    <div class="ui-row platform-migration__status">
      <UiBadge :variant="state.maintenance ? 'warning' : 'neutral'">
        {{
          state.maintenance
            ? state.since
              ? t('platform.migration.maintenance.onSince', { time: format.dateTime(state.since) })
              : t('platform.migration.maintenance.on')
            : t('platform.migration.maintenance.off')
        }}
      </UiBadge>
      <UiButton
        :variant="state.maintenance ? 'secondary' : 'primary'"
        :icon="state.maintenance ? 'lock-open' : 'lock'"
        :loading="switching"
        @click="toggle"
      >
        {{
          state.maintenance
            ? t('platform.migration.maintenance.switchOff')
            : t('platform.migration.maintenance.switchOn')
        }}
      </UiButton>
    </div>

    <h3 class="kern-heading-small">{{ t('platform.migration.export.heading') }}</h3>
    <p class="kern-body">{{ t('platform.migration.export.text') }}</p>
    <UiAlert
      v-if="!state.maintenance"
      variant="warning"
      :title="t('platform.migration.export.notInMaintenance')"
    />
    <form
      :id="formId"
      class="ui-form platform-migration__form"
      method="post"
      action="/api/platform/export"
      novalidate
      @submit="onExport"
    >
      <UiInput
        v-model="passphrase"
        type="password"
        autocomplete="new-password"
        required
        :label="t('platform.migration.export.passphrase')"
        :hint="t('platform.migration.export.passphraseHint', { min: MIGRATION_PASSPHRASE_MIN })"
        :error="errors.passphrase"
      />
      <UiInput
        v-model="repeat"
        type="password"
        autocomplete="new-password"
        required
        :label="t('platform.migration.export.repeat')"
        :error="errors.repeat"
      />
      <input type="hidden" name="passphrase" :value="passphrase" />
      <div>
        <UiButton type="submit" icon="download">
          {{ t('platform.migration.export.download') }}
        </UiButton>
      </div>
    </form>

    <h3 class="kern-heading-small">{{ t('platform.migration.target.heading') }}</h3>
    <ol class="kern-list platform-migration__steps">
      <li>{{ t('platform.migration.target.step1') }}</li>
      <li>{{ t('platform.migration.target.step2') }}</li>
      <li>{{ t('platform.migration.target.step3') }}</li>
      <li>{{ t('platform.migration.target.step4') }}</li>
      <li>{{ t('platform.migration.target.step5') }}</li>
    </ol>
  </section>
</template>
