import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'

// One migration history for all layers. Each layer keeps its tables in
// layers/<module>/server/db/schema.ts.
export default defineConfig({
  dialect: 'postgresql',
  schema: './layers/*/server/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_ADMIN_URL ?? process.env.DATABASE_URL ?? '',
  },
  // Row level security policies are part of the schema.
  entities: { roles: false },
  strict: true,
  verbose: false,
})
