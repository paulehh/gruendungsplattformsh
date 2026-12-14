import { fileURLToPath } from 'node:url'

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineNuxtConfig({
  css: [resolve('./app/assets/css/canvas.css')],
  // Realtime canvas (server/api/canvas/boards/[id]/live.ts).
  nitro: { experimental: { websocket: true } },
  i18n: {
    locales: [
      { code: 'de', file: 'de.json' },
      { code: 'en', file: 'en.json' },
    ],
  },
})
