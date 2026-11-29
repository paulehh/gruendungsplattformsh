<script setup lang="ts">
/**
 * Two-factor sign-in with an authenticator app (I5). Setting it up takes
 * three steps: password, scan and confirm a code, keep the backup codes.
 */
const props = defineProps<{ enabled: boolean; hasPassword: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

type Step = 'idle' | 'password' | 'scan' | 'codes'
type Action = 'enable' | 'disable' | 'codes'

const step = ref<Step>('idle')
const action = ref<Action>('enable')
const password = ref('')
const passwordError = ref<string | null>(null)
const code = ref('')
const codeError = ref<string | null>(null)
const pending = ref(false)
const totpUri = ref('')
const backupCodes = ref<string[]>([])

/** The key for typing it into the app by hand, from `otpauth://…?secret=…`. */
const manualKey = computed(() => {
  const secret = totpUri.value ? new URL(totpUri.value).searchParams.get('secret') : null
  return secret?.match(/.{1,4}/g)?.join(' ') ?? ''
})

function start(next: Action) {
  action.value = next
  password.value = ''
  passwordError.value = null
  step.value = 'password'
}

function cancel() {
  step.value = 'idle'
  password.value = ''
  code.value = ''
  totpUri.value = ''
}

async function confirmPassword() {
  passwordError.value = password.value ? null : t('ui.account.password.errors.current')
  if (passwordError.value) return
  pending.value = true
  try {
    if (action.value === 'enable') {
      const result = await $fetch<{ totpURI: string; backupCodes: string[] }>(
        '/api/auth/two-factor/enable',
        { method: 'POST', body: { password: password.value } },
      )
      totpUri.value = result.totpURI
      backupCodes.value = result.backupCodes
      code.value = ''
      codeError.value = null
      step.value = 'scan'
    } else if (action.value === 'disable') {
      await $fetch('/api/auth/two-factor/disable', {
        method: 'POST',
        body: { password: password.value },
      })
      toast.success(t('ui.twoFactor.account.disabled'))
      cancel()
      emit('changed')
    } else {
      const result = await $fetch<{ backupCodes: string[] }>(
        '/api/auth/two-factor/generate-backup-codes',
        { method: 'POST', body: { password: password.value } },
      )
      backupCodes.value = result.backupCodes
      step.value = 'codes'
    }
    password.value = ''
  } catch (error) {
    if (apiErrorCode(error) === 'auth_invalid_password') passwordError.value = apiError(error)
    else toast.error(apiError(error))
  } finally {
    pending.value = false
  }
}

async function confirmCode() {
  const value = code.value.replace(/\s/g, '')
  codeError.value = /^\d{6}$/.test(value) ? null : t('ui.twoFactor.signIn.errors.format')
  if (codeError.value) return
  pending.value = true
  try {
    await $fetch('/api/auth/two-factor/verify-totp', { method: 'POST', body: { code: value } })
    toast.success(t('ui.twoFactor.account.enabled'))
    step.value = 'codes'
    emit('changed')
  } catch (error) {
    codeError.value = apiError(error)
  } finally {
    pending.value = false
  }
}

function downloadCodes() {
  const text = [t('ui.twoFactor.account.codesFileTitle'), '', ...backupCodes.value, ''].join('\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'backup-codes-gruendungsplattform.txt'
  link.click()
  URL.revokeObjectURL(url)
}

function finish() {
  backupCodes.value = []
  cancel()
}
</script>

<template>
  <UiCard :title="$t('ui.twoFactor.account.title')" :subline="$t('ui.twoFactor.account.lead')">
    <div class="ui-stack">
      <UiAlert
        v-if="!props.hasPassword"
        variant="info"
        :title="$t('ui.twoFactor.account.sso.title')"
      >
        <p class="kern-body">{{ $t('ui.twoFactor.account.sso.text') }}</p>
      </UiAlert>

      <template v-else-if="step === 'idle'">
        <p class="kern-body account-2fa__state">
          <UiBadge :variant="enabled ? 'success' : 'neutral'">
            {{ enabled ? $t('ui.twoFactor.account.on') : $t('ui.twoFactor.account.off') }}
          </UiBadge>
          {{ enabled ? $t('ui.twoFactor.account.onText') : $t('ui.twoFactor.account.offText') }}
        </p>
        <div class="ui-row">
          <UiButton v-if="!enabled" icon="verified-user" @click="start('enable')">
            {{ $t('ui.twoFactor.account.setUp') }}
          </UiButton>
          <template v-else>
            <UiButton variant="secondary" icon="key" @click="start('codes')">
              {{ $t('ui.twoFactor.account.newCodes') }}
            </UiButton>
            <UiButton variant="secondary" icon="block" @click="start('disable')">
              {{ $t('ui.twoFactor.account.disable') }}
            </UiButton>
          </template>
        </div>
      </template>

      <form
        v-else-if="step === 'password'"
        class="ui-form"
        novalidate
        @submit.prevent="confirmPassword"
      >
        <p class="kern-body">{{ $t(`ui.twoFactor.account.passwordFor.${action}`) }}</p>
        <UiInput
          v-model="password"
          type="password"
          :label="$t('ui.account.password.current')"
          :error="passwordError"
          autocomplete="current-password"
          required
        />
        <div class="ui-row">
          <UiButton type="submit" :loading="pending">{{
            $t('ui.twoFactor.account.next')
          }}</UiButton>
          <UiButton variant="secondary" @click="cancel">{{ $t('ui.actions.cancel') }}</UiButton>
        </div>
      </form>

      <form v-else-if="step === 'scan'" class="ui-stack" novalidate @submit.prevent="confirmCode">
        <ol class="kern-list kern-list--number">
          <li>{{ $t('ui.twoFactor.account.scan1') }}</li>
          <li>{{ $t('ui.twoFactor.account.scan2') }}</li>
          <li>{{ $t('ui.twoFactor.account.scan3') }}</li>
        </ol>
        <div class="account-2fa__setup">
          <UiQrCode :value="totpUri" :label="$t('ui.twoFactor.account.qrLabel')" />
          <div class="ui-stack ui-stack--sm">
            <p class="kern-body">{{ $t('ui.twoFactor.account.manual') }}</p>
            <p class="kern-body account-2fa__key">
              <code>{{ manualKey }}</code>
            </p>
          </div>
        </div>
        <div class="ui-form">
          <UiInput
            v-model="code"
            :label="$t('ui.twoFactor.signIn.code')"
            :hint="$t('ui.twoFactor.signIn.codeHint')"
            :error="codeError"
            autocomplete="one-time-code"
            inputmode="numeric"
            :maxlength="7"
            required
          />
          <div class="ui-row">
            <UiButton type="submit" :loading="pending">
              {{ $t('ui.twoFactor.account.confirm') }}
            </UiButton>
            <UiButton variant="secondary" @click="cancel">{{ $t('ui.actions.cancel') }}</UiButton>
          </div>
        </div>
      </form>

      <div v-else class="ui-stack">
        <UiAlert variant="warning" :title="$t('ui.twoFactor.account.codesTitle')" live="status">
          <p class="kern-body">{{ $t('ui.twoFactor.account.codesText') }}</p>
        </UiAlert>
        <ul
          class="ui-plain-list account-2fa__codes"
          :aria-label="$t('ui.twoFactor.account.codesList')"
        >
          <li v-for="item in backupCodes" :key="item">
            <code>{{ item }}</code>
          </li>
        </ul>
        <div class="ui-row">
          <UiButton variant="secondary" icon="download" @click="downloadCodes">
            {{ $t('ui.twoFactor.account.download') }}
          </UiButton>
          <UiButton @click="finish">{{ $t('ui.twoFactor.account.done') }}</UiButton>
        </div>
      </div>
    </div>
  </UiCard>
</template>
