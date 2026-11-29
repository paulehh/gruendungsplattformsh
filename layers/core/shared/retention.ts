/**
 * Retention of every table (M3, ADR 0022). Each module declares in its
 * `module.ts` why it stores the rows of its tables and how they are deleted;
 * `docs/retention.md` is generated from it and a unit test fails as soon as
 * a table has no rule. Rules with `deletedWith: 'age'` are carried out by the
 * daily job `core.retention.purge`.
 *
 * Texts are German: they document the processing (like permission
 * descriptions) and are not shown in the UI.
 */

/** What rows are deleted together with (foreign keys cascade). */
export type RetentionOwner =
  /** The founding team – admins delete archived teams. */
  | 'team'
  /** The person's account. */
  | 'account'
  /** The row it belongs to (e.g. a version with its board); see `note`. */
  | 'parent'
  /** Only with the organization – settings and reference data. */
  | 'organization'

export interface OwnedRetention {
  /** Why the platform stores these rows. */
  purpose: string
  deletedWith: RetentionOwner
  /** Further deletion paths, e.g. "Beratungsteam löscht einzelne Notizen". */
  note?: string
}

/** Deleted automatically `days` after the date in column `after`. */
export interface AgeRetention {
  purpose: string
  deletedWith: 'age'
  days: number
  /** Column (database name) the period starts from, e.g. `created_at`. */
  after: string
  note?: string
  /** The table has no `organization_id` (sessions, verifications): purge once, not per organization. */
  global?: boolean
}

export type RetentionRule = OwnedRetention | AgeRetention

/** Table name (database) → rule. */
export type RetentionMap = Readonly<Record<string, RetentionRule>>

export const isAgeRetention = (rule: RetentionRule): rule is AgeRetention =>
  rule.deletedWith === 'age'

/** A period in days in words for the documentation (`730` → `2 Jahre`). */
export function describeDays(days: number): string {
  if (days % 365 === 0) return days === 365 ? '1 Jahr' : `${days / 365} Jahre`
  if (days % 30 === 0) return days === 30 ? '1 Monat' : `${days / 30} Monate`
  return days === 1 ? '1 Tag' : `${days} Tage`
}
