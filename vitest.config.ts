import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// Tests live in layers/<module>/tests/{unit,integration}.
//  - unit:        pure logic, no database            → pnpm test
//                 (plus tests/unit for the scripts)
//  - integration: real PostgreSQL (docker compose)   → pnpm test:integration
export default defineConfig({
  resolve: {
    alias: {
      '#layers': resolve('./layers'),
      '#gp/modules': resolve('./tests/shims/gp-modules.ts'),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['layers/*/tests/unit/**/*.test.ts', 'tests/unit/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          environment: 'node',
          include: ['layers/*/tests/integration/**/*.test.ts'],
          globalSetup: ['./tests/integration-setup.ts'],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
})
