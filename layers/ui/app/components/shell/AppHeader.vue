<script setup lang="ts">
const navOpen = defineModel<boolean>('navOpen', { default: false })
const { session, signOut } = useSession()
const roleLabel = useRoleLabel()

const logoUrl = computed(() =>
  session.value?.branding.hasLogo ? `/api/branding/logo?v=${session.value.branding.version}` : null,
)
</script>

<template>
  <header class="gp-header">
    <UiButton
      class="gp-header__menu"
      variant="tertiary"
      :icon="navOpen ? 'close' : 'menu'"
      icon-only
      aria-controls="gp-nav"
      :aria-expanded="navOpen"
      @click="navOpen = !navOpen"
    >
      {{ $t('ui.shell.menu') }}
    </UiButton>
    <NuxtLink to="/" class="gp-header__brand">
      <img
        v-if="logoUrl"
        :src="logoUrl"
        :alt="session?.organization.name"
        class="gp-header__logo"
      />
      <span class="gp-header__org">
        <span v-if="!logoUrl">{{ session?.organization.name }}</span>
        <span class="gp-header__platform">{{ $t('ui.shell.platform') }}</span>
      </span>
    </NuxtLink>
    <span class="gp-header__spacer" />
    <div v-if="session" class="gp-header__user">
      <UiIcon name="account-circle" />
      <span class="gp-header__user-text">
        <span class="kern-body kern-body--small"
          ><strong>{{ session.user.name }}</strong></span
        >
        <span class="kern-body kern-body--small ui-muted">{{ roleLabel(session.role) }}</span>
      </span>
      <UiButton variant="tertiary" size="small" icon="logout" @click="signOut()">
        {{ $t('ui.shell.signOut') }}
      </UiButton>
    </div>
  </header>
</template>
