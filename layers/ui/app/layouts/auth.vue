<template>
  <div class="gp-auth">
    <main id="main" class="gp-auth__panel">
      <slot />
    </main>
    <footer class="gp-auth__footer">
      <NuxtLink to="/impressum" class="kern-link kern-link--no-visited-state">{{
        $t('ui.legal.imprint')
      }}</NuxtLink>
      <NuxtLink to="/datenschutz" class="kern-link kern-link--no-visited-state">{{
        $t('ui.legal.privacy')
      }}</NuxtLink>
      <ShellLanguageSwitcher />
    </footer>
    <UiToaster />
  </div>
</template>
