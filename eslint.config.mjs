// @ts-check
import prettier from 'eslint-config-prettier'
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  {
    ignores: ['drizzle/**', 'backups/**', 'e2e/test-results/**', 'e2e/playwright-report/**'],
  },
  {
    rules: {
      // Layout pages render several root nodes inside the layout slot.
      'vue/no-multiple-template-root': 'off',
      'vue/multi-word-component-names': 'off',
      // Console output goes through the structured logger on the server.
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['scripts/**', 'layers/*/server/utils/logger.ts', 'e2e/**'],
    rules: { 'no-console': 'off' },
  },
  // Formatting is Prettier's job.
  prettier,
)
