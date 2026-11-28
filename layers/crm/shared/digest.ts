import { z } from 'zod'
import { addDays, daysBetween } from '../../core/shared/time'

/**
 * Weekly digest of the advisory team (H8): progress, standstill, open
 * requests and what is coming up. Pure logic – shared by the page, the
 * weekly e-mail and the tests.
 */

/** Days the digest looks back. */
export const DIGEST_PERIOD_DAYS = 7
/** A team without any activity for this many days counts as standing still. */
export const STANDSTILL_DAYS = 21
/** Days the digest looks ahead (appointments, deadlines). */
export const UPCOMING_DAYS = 14

export interface DigestProgressItem {
  /** Label `crm.digest.kinds.<kind>` (pluralized with the count). */
  kind: string
  count: number
}

export interface DigestDto {
  /** First day of the period, `YYYY-MM-DD` (platform time zone). */
  since: string
  today: string
  progress: Array<{ teamId: string; teamName: string; items: DigestProgressItem[] }>
  standstill: Array<{
    teamId: string
    teamName: string
    /** Day of the latest activity; `null` when there was none at all. */
    lastActivity: string | null
    days: number | null
  }>
  requests: Array<{
    id: string
    teamId: string
    teamName: string
    reason: string
    status: 'open' | 'scheduled'
    createdAt: string
    days: number
  }>
  upcoming: Array<{
    id: string
    teamId: string
    teamName: string
    /** Icon and label `crm.digest.upcoming.<kind>`: `appointment` or `deadline`. */
    kind: 'appointment' | 'deadline'
    title: string
    day: string
    to: string
  }>
  /** Whether the person gets the digest by e-mail on Mondays. */
  subscribed: boolean
}

export const digestSubscriptionSchema = z.object({ subscribed: z.boolean() })

export function digestPeriod(today: string): { since: string; until: string } {
  return { since: addDays(today, -DIGEST_PERIOD_DAYS), until: addDays(today, UPCOMING_DAYS) }
}

/** Sums progress rows of all sources per team, kinds in a stable order. */
export function mergeProgress(
  rows: ReadonlyArray<{ teamId: string; kind: string; count: number }>,
): Map<string, DigestProgressItem[]> {
  const byTeam = new Map<string, Map<string, number>>()
  for (const row of rows) {
    if (row.count <= 0) continue
    const kinds = byTeam.get(row.teamId) ?? new Map<string, number>()
    kinds.set(row.kind, (kinds.get(row.kind) ?? 0) + row.count)
    byTeam.set(row.teamId, kinds)
  }
  return new Map(
    [...byTeam].map(([teamId, kinds]) => [
      teamId,
      [...kinds]
        .map(([kind, count]) => ({ kind, count }))
        .sort((a, b) => a.kind.localeCompare(b.kind)),
    ]),
  )
}

/**
 * Active teams without activity for `STANDSTILL_DAYS`, longest silence first.
 * Teams that joined less than that ago are not counted – they have just started.
 */
export function findStandstill(
  teams: ReadonlyArray<{ id: string; name: string; since: string }>,
  activity: ReadonlyArray<{ teamId: string; day: string }>,
  today: string,
): DigestDto['standstill'] {
  const latest = new Map<string, string>()
  for (const entry of activity) {
    const known = latest.get(entry.teamId)
    if (!known || entry.day > known) latest.set(entry.teamId, entry.day)
  }
  const limit = addDays(today, -STANDSTILL_DAYS)
  return teams
    .filter((team) => team.since <= limit)
    .flatMap((team) => {
      const last = latest.get(team.id) ?? null
      if (last && last > limit) return []
      return [
        {
          teamId: team.id,
          teamName: team.name,
          lastActivity: last,
          days: last ? daysBetween(last, today) : null,
        },
      ]
    })
    .sort(
      (a, b) =>
        (a.lastActivity ?? '').localeCompare(b.lastActivity ?? '') ||
        a.teamName.localeCompare(b.teamName),
    )
}

export function digestCounts(
  digest: Pick<DigestDto, 'progress' | 'standstill' | 'requests' | 'upcoming'>,
) {
  return {
    progress: digest.progress.length,
    standstill: digest.standstill.length,
    requests: digest.requests.length,
    upcoming: digest.upcoming.length,
  }
}

export function isDigestEmpty(digest: Parameters<typeof digestCounts>[0]): boolean {
  return Object.values(digestCounts(digest)).every((n) => n === 0)
}
