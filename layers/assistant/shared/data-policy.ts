/**
 * Fine-grained data control for the AI assistant. Pure logic, no I/O.
 *
 * Every piece of context that could be sent to a model is a `ContextItem`
 * with a data class. Before a request leaves the application, the items are
 * filtered twice:
 *   1. the organization's matrix: which data class may go to which provider,
 *   2. the team's opt-in: which of its own areas the assistant may use at all
 *      (for external models; see `waivesConsent`).
 * What does not pass is dropped and recorded in the audit log.
 */
import type { Role } from '../../core/shared/policy'

export const DATA_CLASSES = [
  'knowledge',
  'team_internal',
  'personal',
  'financial',
  'ip_confidential',
] as const
export type DataClass = (typeof DATA_CLASSES)[number]

/**
 * Areas of a team's data that the team can release to the assistant.
 * `advisory` is what the advisory team records about the team (notes,
 * consultation requests, appointments) – the opt-in applies to it as well (O4).
 */
export const CONSENT_AREAS = ['readiness', 'tasks', 'ip', 'advisory'] as const
export type ConsentArea = (typeof CONSENT_AREAS)[number]

/** The closed list of permitted providers (ADR 0015) plus the demo model. */
export const PROVIDER_IDS = ['mock', 'local', 'mistral', 'anthropic'] as const
export type ProviderId = (typeof PROVIDER_IDS)[number]

/** Providers that can compute embeddings for the semantic search (ADR 0016). */
export const EMBEDDING_PROVIDER_IDS = ['mock', 'local', 'mistral'] as const
export type EmbeddingProviderId = (typeof EMBEDDING_PROVIDER_IDS)[number]
/** Setting value that switches the semantic search off. */
export const EMBEDDING_OFF = 'none'
export type EmbeddingChoice = EmbeddingProviderId | typeof EMBEDDING_OFF

export interface ProviderInfo {
  id: ProviderId
  model: string
  /** `true` when data leaves the operator's own infrastructure. */
  external: boolean
  /** Whether the environment provides what the provider needs (key, URL). */
  configured: boolean
}

export interface ContextItem {
  dataClass: DataClass
  /** Set for data that belongs to a founding team; such data needs the team's opt-in. */
  teamId?: string
  area?: ConsentArea
  /** Record the item was built from – stored in the audit log, never the text. */
  ref: { type: string; id: string }
  title: string
  text: string
}

export type DataMatrix = Record<DataClass, boolean>
/** teamId → area → allowed */
export type TeamConsent = Record<string, Partial<Record<ConsentArea, boolean>>>

/**
 * Defaults when an organization has not configured anything: models that run
 * on the operator's own infrastructure may see every class, external APIs
 * only the knowledge base.
 */
export function defaultMatrix(provider: Pick<ProviderInfo, 'external'>): DataMatrix {
  return {
    knowledge: true,
    team_internal: !provider.external,
    personal: !provider.external,
    financial: !provider.external,
    ip_confidential: !provider.external,
  }
}

export function resolveMatrix(
  provider: Pick<ProviderInfo, 'id' | 'external'>,
  stored: ReadonlyArray<{ providerId: string; dataClass: string; allowed: boolean }>,
): DataMatrix {
  const matrix = defaultMatrix(provider)
  for (const row of stored) {
    if (
      row.providerId === provider.id &&
      (DATA_CLASSES as readonly string[]).includes(row.dataClass)
    ) {
      matrix[row.dataClass as DataClass] = row.allowed
    }
  }
  return matrix
}

export type BlockReason = 'matrix' | 'consent'

export interface FilterResult {
  allowed: ContextItem[]
  blocked: Array<{ item: ContextItem; reason: BlockReason }>
  /** Team data that passed without the team's opt-in (see `waivesConsent`). */
  waived: ContextItem[]
}

/** Team data is opt-in: without an explicit "yes" for the area it is not used. */
export function hasConsent(
  consent: TeamConsent,
  teamId: string,
  area: ConsentArea | undefined,
): boolean {
  return area !== undefined && consent[teamId]?.[area] === true
}

/**
 * O4 (ADR 0018): the team's opt-in protects its data from leaving the
 * operator's infrastructure. A model on the operator's own infrastructure may
 * work for the advisory team (admins, advisors) without it; external models
 * never. Founders keep their own choice – for them the opt-in always applies.
 * The organization's matrix applies in every case.
 */
export function waivesConsent(provider: Pick<ProviderInfo, 'external'>, role: Role): boolean {
  return !provider.external && role !== 'founder'
}

export function filterContext(
  items: readonly ContextItem[],
  matrix: DataMatrix,
  consent: TeamConsent,
  options: { waiveConsent?: boolean } = {},
): FilterResult {
  const result: FilterResult = { allowed: [], blocked: [], waived: [] }
  for (const item of items) {
    if (!matrix[item.dataClass]) result.blocked.push({ item, reason: 'matrix' })
    else if (item.teamId && !hasConsent(consent, item.teamId, item.area)) {
      if (options.waiveConsent) {
        result.allowed.push(item)
        result.waived.push(item)
      } else result.blocked.push({ item, reason: 'consent' })
    } else result.allowed.push(item)
  }
  return result
}

export function classesOf(items: readonly ContextItem[]): DataClass[] {
  return DATA_CLASSES.filter((dataClass) => items.some((item) => item.dataClass === dataClass))
}
