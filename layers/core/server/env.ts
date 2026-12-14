import { z } from 'zod'

/**
 * Typed, validated configuration. The single place where `process.env` is
 * read on the server. Works inside Nitro and in plain scripts (seed, tests).
 */
const optional = z
  .string()
  .optional()
  .transform((value) => (value && value.trim() !== '' ? value.trim() : undefined))

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_URL: z.url().default('http://localhost:3400'),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),

  DATABASE_URL: z.string().min(1),
  DATABASE_ADMIN_URL: optional,

  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_USER: optional,
  SMTP_PASSWORD: optional,
  SMTP_FROM: z.string().default('Gründungsplattform <no-reply@gruendungsplattform.example>'),

  STORAGE_DRIVER: z.enum(['fs', 's3']).default('fs'),
  STORAGE_FS_PATH: z.string().default('.data/storage'),
  S3_ENDPOINT: optional,
  S3_REGION: z.string().default('eu-central-1'),
  S3_BUCKET: z.string().default('gruendungsplattform'),
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,

  AI_DEFAULT_PROVIDER: z.string().default('mock'),
  AI_LOCAL_BASE_URL: optional,
  AI_LOCAL_MODEL: optional,
  AI_LOCAL_API_KEY: optional,
  MISTRAL_API_KEY: optional,
  MISTRAL_MODEL: z.string().default('mistral-large-latest'),
  ANTHROPIC_API_KEY: optional,
  ANTHROPIC_MODEL: z.string().default('claude-opus-5-5'),
  /** Pause between the words of a streamed demo answer (ms), so streaming is visible. */
  AI_MOCK_STREAM_DELAY_MS: z.coerce.number().int().min(0).max(1000).default(25),

  /** Semantic search (ADR 0016): `mock`, `local`, `mistral` or `none`. */
  AI_DEFAULT_EMBEDDING_PROVIDER: z.string().default('mock'),
  AI_LOCAL_EMBEDDING_MODEL: optional,
  MISTRAL_EMBEDDING_MODEL: z.string().default('mistral-embed'),
  /** Overrides the model-specific similarity threshold (0…1) of semantic hits. */
  AI_EMBEDDING_MIN_SIMILARITY: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.coerce.number().min(0).max(1).optional(),
  ),

  /** Shows the demo accounts on the login page. Never enable in production. */
  DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),

  /**
   * The app runs behind a reverse proxy (Caddy, docs/betrieb.md) that sets
   * X-Forwarded-For. Only then is the header trusted for rate limits and
   * sessions – and the app must not be reachable around the proxy.
   */
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),

  /** Runs background workers and schedules in this instance (pg-boss). */
  JOBS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),

  /** News (ADR 0019): the server fetches feeds and pages of the sources. `false` stops every fetch. */
  NEWS_FETCH_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  /**
   * Hosts (comma-separated) that may resolve to internal addresses and may use
   * `http:` – e.g. the university's intranet. Everything else must be public `https:`.
   */
  NEWS_FETCH_PRIVATE_HOSTS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((host) => host.trim().toLowerCase())
        .filter(Boolean),
    ),

  /**
   * Moving to another server (M14): one-time code that allows restoring a
   * complete backup on /umzug – only while the installation is still empty.
   * Unset: no import possible. Remove it after the move.
   */
  MIGRATION_IMPORT_TOKEN: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined),
    z.string().min(16, 'MIGRATION_IMPORT_TOKEN must be at least 16 characters').optional(),
  ),

  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  AI_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
})

export type Env = z.infer<typeof schema>

let cached: Env | undefined

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source)
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n')
    throw new Error(`Invalid environment configuration:\n${details}`)
  }
  return parsed.data
}

export function useEnv(): Env {
  cached ??= loadEnv()
  return cached
}
