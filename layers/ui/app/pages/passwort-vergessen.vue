<script setup lang="ts">
definePageMeta({ layout: 'auth', public: true })

const { t } = useI18n()
const apiError = useApiError()
useHead({ title: () => t('ui.passwordForgot.title') })

const email = ref('')
const emailError = ref<string | null>(null)
const pending = ref(false)
const failed = ref<string | null>(null)
const sent = ref(false)

async function submit() {
  failed.value = null
  emailError.value = /^\S+@\S+\.\S+$/.test(email.value.trim())
    ? null
    : t('ui.passwordForgot.errors.email')
  if (emailError.value) return
  pending.value = true
  try {
    // Answers the same for unknown addresses – nobody learns who has an account.
    await $fetch('/api/auth/request-password-reset', {
      method: 'POST',
      body: { email: email.value.trim(), redirectTo: '/passwort-neu' },
    })
    sent.value = true
  } catch (error) {
    failed.value = apiError(error)
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div>
      <p class="kern-preline">{{ $t('ui.shell.platform') }}</p>
      <h1 class="kern-heading-large">{{ $t('ui.passwordForgot.title') }}</h1>
      <p class="kern-body kern-body--muted">{{ $t('ui.passwordForgot.lead') }}</p>
    </div>

    <UiAlert
      v-if="sent"
      variant="success"
      :title="$t('ui.passwordForgot.sent.title')"
      live="status"
    >
      <p class="kern-body">{{ $t('ui.passwordForgot.sent.text', { email: email.trim() }) }}</p>
    </UiAlert>
    <UiAlert v-if="failed" variant="danger" :title="failed" live="alert" />

    <form v-if="!sent" class="ui-form" novalidate @submit.prevent="submit">
      <UiInput
        v-model="email"
        :label="$t('ui.login.email')"
        type="email"
        autocomplete="username"
        :error="emailError"
        required
      />
      <UiButton type="submit" icon-right="arrow-forward" :loading="pending">
        {{ $t('ui.passwordForgot.submit') }}
      </UiButton>
    </form>

    <p class="kern-body">
      <NuxtLink to="/login" class="kern-link">{{ $t('ui.passwordForgot.back') }}</NuxtLink>
    </p>
  </div>
</template>
