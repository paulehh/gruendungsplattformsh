<script setup lang="ts">
import { MIN_PASSWORD_LENGTH } from '#layers/core/shared/schemas'

defineProps<{ hasPassword: boolean }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const form = reactive({ current: '', password: '', passwordRepeat: '', signOutOthers: true })
const errors = reactive<{
  current: string | null
  password: string | null
  passwordRepeat: string | null
}>({ current: null, password: null, passwordRepeat: null })
const pending = ref(false)
const pendingRevoke = ref(false)

function validate(): boolean {
  errors.current = form.current ? null : t('ui.account.password.errors.current')
  errors.password =
    form.password.length >= MIN_PASSWORD_LENGTH
      ? null
      : t('ui.passwordReset.errors.tooShort', { n: MIN_PASSWORD_LENGTH })
  errors.passwordRepeat =
    form.password === form.passwordRepeat ? null : t('ui.passwordReset.errors.mismatch')
  return !errors.current && !errors.password && !errors.passwordRepeat
}

async function change() {
  if (!validate()) return
  pending.value = true
  try {
    await $fetch('/api/auth/change-password', {
      method: 'POST',
      body: {
        currentPassword: form.current,
        newPassword: form.password,
        revokeOtherSessions: form.signOutOthers,
      },
    })
    Object.assign(form, { current: '', password: '', passwordRepeat: '' })
    toast.success(t('ui.account.password.changed'))
  } catch (error) {
    if (apiErrorCode(error) === 'auth_invalid_password') errors.current = apiError(error)
    else toast.error(apiError(error))
  } finally {
    pending.value = false
  }
}

async function signOutOthers() {
  pendingRevoke.value = true
  try {
    await $fetch('/api/auth/revoke-other-sessions', { method: 'POST', body: {} })
    toast.success(t('ui.account.sessions.revoked'))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    pendingRevoke.value = false
  }
}
</script>

<template>
  <UiCard :title="$t('ui.account.password.title')" :subline="$t('ui.account.password.lead')">
    <div class="ui-stack">
      <UiAlert v-if="!hasPassword" variant="info" :title="$t('ui.account.password.none.title')">
        <p class="kern-body">{{ $t('ui.account.password.none.text') }}</p>
      </UiAlert>
      <form v-else class="ui-form" novalidate @submit.prevent="change">
        <UiInput
          v-model="form.current"
          type="password"
          :label="$t('ui.account.password.current')"
          :error="errors.current"
          autocomplete="current-password"
          required
        />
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
        <UiCheckbox
          v-model="form.signOutOthers"
          :label="$t('ui.account.password.signOutOthers')"
          :hint="$t('ui.account.password.signOutOthersHint')"
        />
        <div>
          <UiButton type="submit" :loading="pending">{{
            $t('ui.account.password.submit')
          }}</UiButton>
        </div>
      </form>

      <div class="ui-stack ui-stack--sm">
        <h3 class="kern-heading-small">{{ $t('ui.account.sessions.title') }}</h3>
        <p class="kern-body">{{ $t('ui.account.sessions.text') }}</p>
        <div>
          <UiButton
            variant="secondary"
            icon="logout"
            :loading="pendingRevoke"
            @click="signOutOthers"
          >
            {{ $t('ui.account.sessions.revoke') }}
          </UiButton>
        </div>
      </div>
    </div>
  </UiCard>
</template>
