<script setup lang="ts">
import type { AccountDto } from '#layers/core/shared/schemas'

definePageMeta({ access: 'core.account.manage' })

const { t } = useI18n()
useHead({ title: () => t('ui.account.title') })

const { data: account } = await useFetch<AccountDto>('/api/account')
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <UiPageHeader :title="$t('ui.account.title')" :lead="$t('ui.account.lead')" />
    <template v-if="account">
      <AccountProfileCard :account="account" @saved="account = $event" />
      <AccountPasswordCard :has-password="account.hasPassword" />
    </template>
  </div>
</template>
