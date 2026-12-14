// App shell. Functional code lives in layers/* (auto-registered by Nuxt);
// see AGENTS.md → "Wie lege ich ein neues Modul an".
export default defineNuxtConfig({
  compatibilityDate: '2026-11-01',
  modules: ['@nuxt/eslint', '@nuxtjs/i18n'],
  devtools: { enabled: false },
  // No telemetry, no third-party requests (DSGVO).
  telemetry: false,
  devServer: { port: Number(process.env.APP_PORT ?? 3400) },
  app: {
    head: {
      htmlAttrs: { lang: 'de', 'data-kern-theme': 'light' },
      title: 'Gründungsplattform',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    },
  },
  // Stylesheets as files, not inline <style> tags – required by the strict CSP.
  features: { inlineStyles: false },
  typescript: { strict: true },
  i18n: {
    defaultLocale: 'de',
    strategy: 'no_prefix',
    detectBrowserLanguage: false,
    // Language per person (M7): plugins/locale.ts in the core layer decides.
    locales: [
      { code: 'de', language: 'de-DE', name: 'Deutsch', file: 'de.json' },
      { code: 'en', language: 'en-GB', name: 'English', file: 'en.json' },
    ],
  },
  eslint: { config: { stylistic: false } },
})
