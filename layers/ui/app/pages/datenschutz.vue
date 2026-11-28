<script setup lang="ts">
definePageMeta({ layout: 'auth', public: true })

const { t } = useI18n()
useHead({ title: () => t('ui.legal.privacy') })

const { data } = await useFetch('/api/branding/legal')
const { session } = useSession()
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div>
      <p v-if="data?.organizationName" class="kern-preline">{{ data.organizationName }}</p>
      <h1 class="kern-heading-large">{{ $t('ui.legal.privacy') }}</h1>
    </div>
    <UiMarkdown v-if="data?.privacyPolicy" :source="data.privacyPolicy" />
    <UiAlert v-else variant="info" :title="$t('ui.legal.missing.title')">
      <p class="kern-body">{{ $t('ui.legal.missing.text') }}</p>
    </UiAlert>
    <NuxtLink :to="session ? '/' : '/login'" class="kern-link kern-link--no-visited-state">
      {{ session ? $t('ui.legal.backHome') : $t('ui.legal.backLogin') }}
    </NuxtLink>
  </div>
</template>
