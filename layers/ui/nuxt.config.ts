import { fileURLToPath } from 'node:url'

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// KERN UX is bundled from npm (fonts included) – nothing is loaded from a CDN.
export default defineNuxtConfig({
  css: [
    '@kern-ux/native/dist/fonts/fira-sans.css',
    '@kern-ux/native/dist/kern.min.css',
    resolve('./app/assets/css/app.css'),
  ],
  i18n: {
    locales: [
      { code: 'de', file: 'de.json' },
      { code: 'en', file: 'en.json' },
    ],
  },
})
