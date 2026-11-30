<script setup lang="ts">
import type { DemoAccount } from '#layers/core/shared/demo'
import { safeRedirect } from '#layers/core/app/middleware/auth.global'
import { apiErrorCode } from '#layers/core/shared/api-error'

definePageMeta({ layout: 'auth', public: true })

const { t } = useI18n()
const { signIn } = useSession()
const route = useRoute()
const roleLabel = useRoleLabel()
useHead({ title: () => t('ui.login.title') })

const email = ref('')
const password = ref('')
const pending = ref(false)
const failed = ref<'credentials' | 'rate_limited' | 'no_membership' | 'rejected' | null>(null)
/** Back from „Neues Passwort“: the new password works, every old session ended. */
const passwordChanged = computed(() => route.query.passwort === 'neu')

const { data: demo } = await useFetch<{
  enabled: boolean
  password: string | null
  accounts: DemoAccount[]
}>('/api/demo-accounts')

async function submit() {
  pending.value = true
  failed.value = null
  try {
    const session = await signIn(email.value, password.value)
    if (session === 'two_factor') {
      await navigateTo({
        path: '/anmeldung/zweiter-faktor',
        query: { redirect: route.query.redirect },
      })
      return
    }
    if (session === 'platform') {
      await navigateTo('/plattform')
      return
    }
    if (!session) {
      failed.value = 'no_membership'
      return
    }
    await navigateTo(safeRedirect(route.query.redirect))
  } catch (error) {
    failed.value = signInFailure(error)
  } finally {
    pending.value = false
  }
}

/**
 * Only an answer that says so means "no membership". Other refusals (e.g.
 * Better Auth's origin check when APP_URL does not match the address in the
 * browser) must not look like a missing access.
 */
function signInFailure(error: unknown): NonNullable<typeof failed.value> {
  const status = (error as { statusCode?: number }).statusCode
  const code = apiErrorCode(error)
  if (status === 429) return 'rate_limited'
  if (code === 'no_membership') return 'no_membership'
  if (status === 401 || code === 'auth_invalid_email_or_password') return 'credentials'
  return 'rejected'
}

function useDemoAccount(account: DemoAccount) {
  email.value = account.email
  password.value = demo.value?.password ?? ''
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div>
      <p class="kern-preline">{{ $t('ui.shell.platform') }}</p>
      <h1 class="kern-heading-large">{{ $t('ui.login.title') }}</h1>
      <p class="kern-body kern-body--muted">{{ $t('ui.login.lead') }}</p>
    </div>

    <UiAlert
      v-if="passwordChanged && !failed"
      variant="success"
      :title="$t('ui.login.passwordChanged.title')"
      live="status"
    >
      <p class="kern-body">{{ $t('ui.login.passwordChanged.text') }}</p>
    </UiAlert>

    <UiAlert
      v-if="failed"
      variant="danger"
      :title="$t(`ui.login.errors.${failed}.title`)"
      live="alert"
    >
      <p class="kern-body">{{ $t(`ui.login.errors.${failed}.text`) }}</p>
    </UiAlert>

    <form class="ui-form" novalidate @submit.prevent="submit">
      <UiInput
        v-model="email"
        :label="$t('ui.login.email')"
        type="email"
        autocomplete="username"
        required
      />
      <UiInput
        v-model="password"
        :label="$t('ui.login.password')"
        type="password"
        autocomplete="current-password"
        required
      />
      <UiButton type="submit" icon-right="arrow-forward" :loading="pending">{{
        $t('ui.login.submit')
      }}</UiButton>
    </form>
    <p class="kern-body">
      <NuxtLink to="/passwort-vergessen" class="kern-link">{{ $t('ui.login.forgot') }}</NuxtLink>
    </p>

    <UiCard
      v-if="demo?.enabled"
      :title="$t('ui.login.demo.title')"
      :subline="$t('ui.login.demo.text')"
      :level="2"
    >
      <ul class="ui-plain-list ui-stack ui-stack--sm">
        <li v-for="account in demo.accounts" :key="account.email" class="ui-row ui-row--between">
          <span class="kern-body kern-body--small">
            <strong>{{ roleLabel(account.role) }}</strong> · {{ account.organization }}
            <template v-if="account.note"> · {{ account.note }}</template>
            <br />
            <span class="ui-muted">{{ account.email }}</span>
          </span>
          <UiButton variant="secondary" size="small" @click="useDemoAccount(account)">
            {{ $t('ui.login.demo.use') }}
            <span class="kern-sr-only">: {{ account.name }}, {{ account.organization }}</span>
          </UiButton>
        </li>
      </ul>
    </UiCard>
  </div>
</template>
