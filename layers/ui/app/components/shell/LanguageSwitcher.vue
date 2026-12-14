<script setup lang="ts">
import type { Locale } from '#layers/core/shared/locale'

/**
 * Switches the interface to another language (M7) – in the header and on the
 * sign-in pages. Each button names its language in that language.
 */
const { locale, options, change } = useLanguage()
const toast = useToast()
const apiError = useApiError()
const pending = ref(false)

const others = computed(() => options.filter((option) => option.code !== locale.value))

async function select(code: Locale) {
  pending.value = true
  try {
    await change(code)
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UiButton
    v-for="option in others"
    :key="option.code"
    variant="tertiary"
    size="small"
    icon="translate"
    class="gp-header__switch"
    :lang="option.tag"
    :loading="pending"
    @click="select(option.code)"
  >
    {{ option.name }}
  </UiButton>
</template>
