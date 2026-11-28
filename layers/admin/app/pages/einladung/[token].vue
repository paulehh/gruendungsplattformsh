<script setup lang="ts">
import type { InvitationInfoDto } from '#layers/admin/shared/schemas'

definePageMeta({ layout: 'auth', public: true })

const { t } = useI18n()
const route = useRoute()
const apiError = useApiError()
const roleLabel = useRoleLabel()
const { session, signIn, refresh: refreshSession } = useSession()
useHead({ title: () => t('admin.accept.title') })

const token = String(route.params.token ?? '')
const { data: info } = await useFetch<InvitationInfoDto>(
  `/api/invitations/${encodeURIComponent(token)}`,
)

const form = reactive({ name: '', password: '', passwordRepeat: '' })
const errors = reactive<{
  name: string | null
  password: string | null
  passwordRepeat: string | null
}>({
  name: null,
  password: null,
  passwordRepeat: null,
})
const failed = ref<string | null>(null)
const pending = ref(false)
/** Set after an existing account accepted: it has to sign in with its own password. */
const acceptedExisting = ref(false)

function validate(): boolean {
  errors.name = form.name.trim() ? null : t('admin.accept.errors.nameRequired')
  errors.password = form.password.length >= 10 ? null : t('admin.accept.errors.passwordTooShort')
  errors.passwordRepeat =
    form.password === form.passwordRepeat ? null : t('admin.accept.errors.passwordMismatch')
  return !errors.name && !errors.password && !errors.passwordRepeat
}

async function accept() {
  failed.value = null
  const createsAccount = !info.value?.userExists
  if (createsAccount && !validate()) return
  pending.value = true
  try {
    const result = await $fetch<{ email: string; userCreated: boolean }>(
      `/api/invitations/${encodeURIComponent(token)}/accept`,
      {
        method: 'POST',
        body: createsAccount ? { name: form.name, password: form.password } : {},
      },
    )
    if (result.userCreated) {
      await signIn(result.email, form.password)
      await navigateTo('/')
    } else if (session.value?.user.email === result.email) {
      await refreshSession()
      await navigateTo('/')
    } else {
      acceptedExisting.value = true
    }
  } catch (error) {
    failed.value = apiError(error)
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <template v-if="!info">
      <h1 class="kern-heading-large">{{ t('admin.accept.title') }}</h1>
      <UiAlert variant="warning" :title="t('admin.accept.invalid.title')">
        <p class="kern-body">{{ t('admin.accept.invalid.text') }}</p>
      </UiAlert>
      <div>
        <UiButton variant="secondary" to="/login" icon-right="arrow-forward">
          {{ t('admin.accept.invalid.login') }}
        </UiButton>
      </div>
    </template>

    <template v-else-if="acceptedExisting">
      <h1 class="kern-heading-large">{{ t('admin.accept.done.title') }}</h1>
      <UiAlert variant="success" :title="t('admin.accept.done.title')" live="status">
        <p class="kern-body">
          {{ t('admin.accept.done.text', { organization: info.organizationName }) }}
        </p>
      </UiAlert>
      <div>
        <UiButton to="/login" icon-right="arrow-forward">{{
          t('admin.accept.done.login')
        }}</UiButton>
      </div>
    </template>

    <template v-else>
      <div>
        <p class="kern-preline">{{ t('ui.shell.platform') }}</p>
        <h1 class="kern-heading-large">{{ t('admin.accept.title') }}</h1>
        <p class="kern-body kern-body--muted">
          {{ t('admin.accept.lead', { organization: info.organizationName }) }}
        </p>
      </div>

      <dl class="kern-description-list admin-accept__facts">
        <div class="kern-description-list-item">
          <dt class="kern-description-list-item__key">{{ t('admin.accept.email') }}</dt>
          <dd class="kern-description-list-item__value">{{ info.email }}</dd>
        </div>
        <div class="kern-description-list-item">
          <dt class="kern-description-list-item__key">{{ t('admin.accept.role') }}</dt>
          <dd class="kern-description-list-item__value">{{ roleLabel(info.role) }}</dd>
        </div>
      </dl>

      <UiAlert v-if="failed" variant="danger" :title="failed" live="alert" />

      <form class="ui-form" novalidate @submit.prevent="accept">
        <template v-if="info.userExists">
          <UiAlert variant="info" :title="t('admin.accept.existing.title')">
            <p class="kern-body">{{ t('admin.accept.existing.text') }}</p>
          </UiAlert>
          <UiButton type="submit" icon-right="arrow-forward" :loading="pending">
            {{ t('admin.accept.existing.submit') }}
          </UiButton>
        </template>
        <template v-else>
          <UiInput
            v-model="form.name"
            :label="t('admin.accept.name')"
            :error="errors.name"
            autocomplete="name"
            :maxlength="120"
            required
          />
          <UiInput
            v-model="form.password"
            type="password"
            :label="t('admin.accept.password')"
            :hint="t('admin.accept.passwordHint')"
            :error="errors.password"
            autocomplete="new-password"
            required
          />
          <UiInput
            v-model="form.passwordRepeat"
            type="password"
            :label="t('admin.accept.passwordRepeat')"
            :error="errors.passwordRepeat"
            autocomplete="new-password"
            required
          />
          <UiButton type="submit" icon-right="arrow-forward" :loading="pending">
            {{ t('admin.accept.submit') }}
          </UiButton>
        </template>
      </form>
    </template>
  </div>
</template>
