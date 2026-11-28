import type { Env } from '#layers/core/server/env'
import type { ProviderId, ProviderInfo } from '../../shared/data-policy'
import { PROVIDER_IDS } from '../../shared/data-policy'
import { createAnthropicProvider } from './anthropic'
import { createMockProvider } from './mock'
import { createOpenAiCompatibleProvider } from './openai-compatible'
import type { AiProvider } from './types'

const MISTRAL_BASE_URL = 'https://api.mistral.ai/v1'

/**
 * Which providers exist is decided by the environment (keys and URLs are
 * secrets and never stored in the database). Which one an organization uses
 * and what it may receive is configured per organization.
 */
export function listProviders(env: Env): ProviderInfo[] {
  return [
    { id: 'mock', model: 'mock-1', external: false, configured: true },
    {
      id: 'local',
      model: env.AI_LOCAL_MODEL ?? '',
      external: false,
      configured: Boolean(env.AI_LOCAL_BASE_URL && env.AI_LOCAL_MODEL),
    },
    {
      id: 'mistral',
      model: env.MISTRAL_MODEL,
      external: true,
      configured: Boolean(env.MISTRAL_API_KEY),
    },
    {
      id: 'anthropic',
      model: env.ANTHROPIC_MODEL,
      external: true,
      configured: Boolean(env.ANTHROPIC_API_KEY),
    },
  ]
}

export function isProviderId(value: string): value is ProviderId {
  return (PROVIDER_IDS as readonly string[]).includes(value)
}

/** Provider an organization ends up with: its choice if usable, else the platform default, else the mock. */
export function resolveProviderId(env: Env, chosen: string | null | undefined): ProviderId {
  const configured = new Set(
    listProviders(env)
      .filter((provider) => provider.configured)
      .map((provider) => provider.id),
  )
  for (const candidate of [chosen, env.AI_DEFAULT_PROVIDER]) {
    if (candidate && isProviderId(candidate) && configured.has(candidate)) return candidate
  }
  return 'mock'
}

export function createProvider(env: Env, id: ProviderId): AiProvider {
  const info = listProviders(env).find((provider) => provider.id === id)!
  switch (id) {
    case 'local':
      return createOpenAiCompatibleProvider({
        info,
        baseUrl: env.AI_LOCAL_BASE_URL!,
        apiKey: env.AI_LOCAL_API_KEY,
        streamUsage: true,
      })
    case 'mistral':
      return createOpenAiCompatibleProvider({
        info,
        baseUrl: MISTRAL_BASE_URL,
        apiKey: env.MISTRAL_API_KEY,
      })
    case 'anthropic':
      return createAnthropicProvider({ apiKey: env.ANTHROPIC_API_KEY!, model: env.ANTHROPIC_MODEL })
    default:
      return createMockProvider({ delayMs: env.AI_MOCK_STREAM_DELAY_MS })
  }
}
