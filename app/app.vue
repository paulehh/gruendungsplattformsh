<script setup lang="ts">
useTheme()
// Language of the page for screen readers and hyphenation (M7).
useHead({ htmlAttrs: { lang: useLanguage().tag } })
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
