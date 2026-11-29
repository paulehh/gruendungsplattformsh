<script setup lang="ts">
import { safeRedirect } from '#layers/core/app/middleware/auth.global'

/**
 * Second step of the sign-in (I5): the password was right, now a code from
 * the authenticator app – or one of the backup codes. Better Auth keeps the
 * half-finished sign-in in a signed cookie for ten minutes.
 */
definePageMeta({ layout: 'auth', public: true })

const { t } = useI18n()
const route = useRoute()
const apiError = useApiError()
const { verifySecondFactor } = useSession()
useHead({ title: () => t('ui.twoFactor.signIn.title') })

const backupCode = ref(false)
const code = ref('')
const trustDevice = ref(false)
const codeError = ref<string | null>(null)
const failed = ref<string | null>(null)
/** The ten minutes are over or the page was opened without a sign-in. */
const expired = ref(false)
const pending = ref(false)

function useBackupCode(value: boolean) {
  backupCode.value = value
  code.value = ''
  codeError.value = null
  failed.value = null
}

async function submit() {
  failed.value = null
  const value = backupCode.value ? code.value.trim() : code.value.replace(/\s/g, '')
  codeError.value = backupCode.value
    ? value
      ? null
      : t('ui.twoFactor.signIn.errors.backupRequired')
    : /^\d{6}$/.test(value)
      ? null
      : t('ui.twoFactor.signIn.errors.format')
  if (codeError.value) return
  pending.value = true
  try {
    const session = await verifySecondFactor(value, {
      backupCode: backupCode.value,
      trustDevice: trustDevice.value,
    })
    if (session === 'platform') {
      await navigateTo('/plattform')
      return
    }
    if (!session) {
      failed.value = t('ui.login.errors.no_membership.text')
      return
    }
    await navigateTo(safeRedirect(route.query.redirect))
  } catch (error) {
    const errorCode = apiErrorCode(error)
    if (errorCode === 'auth_invalid_two_factor_cookie') expired.value = true
    else if (errorCode === 'auth_invalid_code' || errorCode === 'auth_invalid_backup_code') {
      codeError.value = apiError(error)
    } else failed.value = apiError(error)
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div>
      <p class="kern-preline">{{ $t('ui.shell.platform') }}</p>
      <h1 class="kern-heading-large">{{ $t('ui.twoFactor.signIn.title') }}</h1>
      <p v-if="!expired" class="kern-body kern-body--muted">
        {{ backupCode ? $t('ui.twoFactor.signIn.leadBackup') : $t('ui.twoFactor.signIn.lead') }}
      </p>
    </div>

    <template v-if="expired">
      <UiAlert variant="warning" :title="$t('ui.twoFactor.signIn.expired.title')" live="alert">
        <p class="kern-body">{{ $t('ui.twoFactor.signIn.expired.text') }}</p>
      </UiAlert>
      <div>
        <UiButton to="/login" icon-right="arrow-forward">{{
          $t('ui.passwordForgot.back')
        }}</UiButton>
      </div>
    </template>

    <template v-else>
      <UiAlert v-if="failed" variant="danger" :title="failed" live="alert" />
      <form class="ui-form" novalidate @submit.prevent="submit">
        <UiInput
          v-if="!backupCode"
          v-model="code"
          :label="$t('ui.twoFactor.signIn.code')"
          :hint="$t('ui.twoFactor.signIn.codeHint')"
          :error="codeError"
          autocomplete="one-time-code"
          inputmode="numeric"
          :maxlength="7"
          required
        />
        <UiInput
          v-else
          v-model="code"
          :label="$t('ui.twoFactor.signIn.backup')"
          :hint="$t('ui.twoFactor.signIn.backupHint')"
          :error="codeError"
          autocomplete="off"
          :maxlength="20"
          required
        />
        <UiCheckbox
          v-model="trustDevice"
          :label="$t('ui.twoFactor.signIn.trust')"
          :hint="$t('ui.twoFactor.signIn.trustHint')"
        />
        <UiButton type="submit" icon-right="arrow-forward" :loading="pending">
          {{ $t('ui.twoFactor.signIn.submit') }}
        </UiButton>
      </form>
      <div>
        <UiButton variant="tertiary" icon="key" @click="useBackupCode(!backupCode)">
          {{ backupCode ? $t('ui.twoFactor.signIn.useApp') : $t('ui.twoFactor.signIn.useBackup') }}
        </UiButton>
      </div>
    </template>
  </div>
</template>
