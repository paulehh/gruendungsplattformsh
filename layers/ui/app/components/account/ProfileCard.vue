<script setup lang="ts">
import type { AccountDto } from '#layers/core/shared/schemas'

const props = defineProps<{ account: AccountDto }>()
const emit = defineEmits<{ saved: [account: AccountDto] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { refresh } = useSession()

const name = ref(props.account.name)
const nameError = ref<string | null>(null)
const pending = ref(false)

async function save() {
  nameError.value = name.value.trim() ? null : t('ui.account.profile.errors.name')
  if (nameError.value) return
  pending.value = true
  try {
    const saved = await $fetch<AccountDto>('/api/account', {
      method: 'PATCH',
      body: { name: name.value },
    })
    emit('saved', saved)
    await refresh()
    toast.success(t('ui.account.profile.saved'))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UiCard :title="$t('ui.account.profile.title')" :subline="$t('ui.account.profile.lead')">
    <form class="ui-form" novalidate @submit.prevent="save">
      <UiInput
        v-model="name"
        :label="$t('ui.account.profile.name')"
        :error="nameError"
        autocomplete="name"
        :maxlength="120"
        required
      />
      <UiInput
        :model-value="account.email"
        :label="$t('ui.account.profile.email')"
        :hint="$t('ui.account.profile.emailHint')"
        type="email"
        readonly
        hide-optional
      />
      <div>
        <UiButton type="submit" :loading="pending">{{ $t('ui.account.profile.save') }}</UiButton>
      </div>
    </form>
  </UiCard>
</template>
