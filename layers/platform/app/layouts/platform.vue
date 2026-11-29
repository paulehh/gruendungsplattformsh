<script setup lang="ts">
/** Shell of the platform area (I8): no organization, no module navigation. */
const { session, signOut } = useSession()
const { data: operator } = await usePlatformSession()
</script>

<template>
  <div class="gp-shell platform-shell">
    <a class="gp-skip-link" href="#main">{{ $t('ui.shell.skip') }}</a>
    <header class="gp-header">
      <NuxtLink to="/plattform" class="gp-header__brand">
        <span class="gp-header__org">
          <span>{{ $t('platform.title') }}</span>
          <span class="gp-header__platform">{{ $t('ui.shell.platform') }}</span>
        </span>
      </NuxtLink>
      <span class="gp-header__spacer" />
      <div class="gp-header__user">
        <UiButton v-if="session" variant="tertiary" size="small" icon="corporate-fare" to="/">
          {{ $t('platform.backToOrganization') }}
        </UiButton>
        <span v-if="operator" class="kern-body kern-body--small">
          <strong>{{ operator.name }}</strong>
        </span>
        <UiButton variant="tertiary" size="small" icon="logout" @click="signOut()">
          {{ $t('ui.shell.signOut') }}
        </UiButton>
      </div>
    </header>
    <div class="gp-shell__body">
      <main id="main" class="gp-main" tabindex="-1">
        <div class="gp-page">
          <slot />
        </div>
      </main>
    </div>
    <UiToaster />
  </div>
</template>
