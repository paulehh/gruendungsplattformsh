<script setup lang="ts">
import type { Locale } from '#layers/core/shared/locale'

/** Language of the own account (M7); the header offers the same switch. */
const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { locale, options, change } = useLanguage()

const selected = ref<Locale>(locale.value)
const pending = ref(false)
watch(locale, (value) => (selected.value = value))

async function save() {
  pending.value = true
  try {
    await change(selected.value)
    toast.success(t('ui.account.language.saved'))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UiCard :title="$t('ui.account.language.title')" :subline="$t('ui.account.language.lead')">
    <form class="ui-form" novalidate @submit.prevent="save">
      <UiSelect
        v-model="selected"
        :label="$t('ui.account.language.label')"
        :options="options.map((option) => ({ value: option.code, label: option.name }))"
        required
      />
      <div>
        <UiButton type="submit" :loading="pending">{{ $t('ui.account.language.save') }}</UiButton>
      </div>
    </form>
  </UiCard>
</template>
