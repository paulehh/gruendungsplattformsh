<script setup lang="ts">
import type { AccountDto } from '#layers/core/shared/schemas'

definePageMeta({ access: 'core.account.manage' })

const { t } = useI18n()
const { session } = useSession()
useHead({ title: () => t('ui.account.title') })

const { data: account, refresh: refreshAccount } = await useFetch<AccountDto>('/api/account')
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <UiPageHeader :title="$t('ui.account.title')" :lead="$t('ui.account.lead')" />
    <template v-if="account">
      <AccountProfileCard :account="account" @saved="account = $event" />
      <AccountLanguageCard />
      <UiCard
        :title="$t('ui.account.organizations.title')"
        :subline="
          (session?.organizations.length ?? 0) > 1
            ? $t('ui.account.organizations.lead')
            : $t('ui.account.organizations.leadSingle')
        "
      >
        <AccountOrganizationList />
      </UiCard>
      <AccountPasswordCard :has-password="account.hasPassword" />
      <AccountTwoFactorCard
        :enabled="account.twoFactorEnabled"
        :has-password="account.hasPassword"
        @changed="refreshAccount()"
      />
    </template>
  </div>
</template>
