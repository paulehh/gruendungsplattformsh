<script setup lang="ts">
const navOpen = ref(false)
const route = useRoute()
const main = ref<HTMLElement | null>(null)

// Close the mobile menu and move focus to the content after navigation so
// keyboard and screen reader users land on the new page.
watch(
  () => route.path,
  () => {
    navOpen.value = false
    nextTick(() => main.value?.focus({ preventScroll: true }))
  },
)
</script>

<template>
  <div class="gp-shell">
    <a class="gp-skip-link" href="#main">{{ $t('ui.shell.skip') }}</a>
    <ShellAppHeader v-model:nav-open="navOpen" />
    <div class="gp-shell__body">
      <ShellAppNav :open="navOpen" />
      <main id="main" ref="main" class="gp-main" tabindex="-1">
        <div class="gp-page">
          <slot />
        </div>
      </main>
    </div>
    <UiToaster />
  </div>
</template>
