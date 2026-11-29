<script setup lang="ts">
import { MIN_PASSWORD_LENGTH } from '#layers/core/shared/schemas'

definePageMeta({ layout: 'auth', public: true })

const { t } = useI18n()
const route = useRoute()
const apiError = useApiError()
useHead({ title: () => t('ui.passwordReset.title') })

// Better Auth checks the link from the e-mail and forwards here with `token`
// (valid) or `error` (unknown, used or expired).
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const invalidLink = computed(() => !token.value || typeof route.query.error === 'string')

const form = reactive({ password: '', passwordRepeat: '' })
const errors = reactive<{ password: string | null; passwordRepeat: string | null }>({
  password: null,
  passwordRepeat: null,
})
const pending = ref(false)
const failed = ref<string | null>(null)

function validate(): boolean {
  errors.password =
    form.password.length >= MIN_PASSWORD_LENGTH
      ? null
      : t('ui.passwordReset.errors.tooShort', { n: MIN_PASSWORD_LENGTH })
  errors.passwordRepeat =
    form.password === form.passwordRepeat ? null : t('ui.passwordReset.errors.mismatch')
  return !errors.password && !errors.passwordRepeat
}

async function submit() {
  failed.value = null
  if (!validate()) return
  pending.value = true
  try {
    await $fetch('/api/auth/reset-password', {
      method: 'POST',
      body: { newPassword: form.password, token: token.value },
    })
    await navigateTo({ path: '/login', query: { passwort: 'neu' } })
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
      <h1 class="kern-heading-large">{{ $t('ui.passwordReset.title') }}</h1>
      <p v-if="!invalidLink" class="kern-body kern-body--muted">
        {{ $t('ui.passwordReset.lead') }}
      </p>
    </div>

    <template v-if="invalidLink">
      <UiAlert variant="warning" :title="$t('ui.passwordReset.invalid.title')">
        <p class="kern-body">{{ $t('ui.passwordReset.invalid.text') }}</p>
      </UiAlert>
      <div>
        <UiButton to="/passwort-vergessen" icon-right="arrow-forward">
          {{ $t('ui.passwordReset.invalid.again') }}
        </UiButton>
      </div>
    </template>

    <template v-else>
      <UiAlert v-if="failed" variant="danger" :title="failed" live="alert" />
      <form class="ui-form" novalidate @submit.prevent="submit">
        <UiInput
          v-model="form.password"
          type="password"
          :label="$t('ui.passwordReset.password')"
          :hint="$t('ui.passwordReset.hint', { n: MIN_PASSWORD_LENGTH })"
          :error="errors.password"
          autocomplete="new-password"
          required
        />
        <UiInput
          v-model="form.passwordRepeat"
          type="password"
          :label="$t('ui.passwordReset.passwordRepeat')"
          :error="errors.passwordRepeat"
          autocomplete="new-password"
          required
        />
        <UiButton type="submit" icon-right="arrow-forward" :loading="pending">
          {{ $t('ui.passwordReset.submit') }}
        </UiButton>
      </form>
    </template>

    <p class="kern-body">
      <NuxtLink to="/login" class="kern-link">{{ $t('ui.passwordForgot.back') }}</NuxtLink>
    </p>
  </div>
</template>
