import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import type { CalendarEntryDto } from '../../shared/schemas'

/**
 * Extension point of the calendar: other modules show their dates (e.g. the
 * deadlines of industrial property rights) in the CRM calendar and in the
 * personal iCal feed without the CRM reading their tables. Each module
 * registers a source from a Nitro plugin.
 *
 * `list` runs inside the caller's tenant transaction and MUST check the
 * caller's rights itself (return `[]` when the module's read permission is
 * missing) – the calendar shows exactly what the person may see.
 */
export interface CalendarSource {
  id: string
  /** Module that owns the data; the source is skipped when the module is switched off. */
  moduleId: string
  list(
    db: Tx,
    ctx: RequestContext,
    range: { from: string; to: string; teamId?: string },
  ): Promise<CalendarEntryDto[]>
}

const sources = new Map<string, CalendarSource>()

export function registerCalendarSource(source: CalendarSource): void {
  sources.set(source.id, source)
}

/** Entries of all registered sources of enabled modules, ordered by day. */
export async function listCalendarEntries(
  db: Tx,
  ctx: RequestContext,
  range: { from: string; to: string; teamId?: string },
): Promise<CalendarEntryDto[]> {
  const entries: CalendarEntryDto[] = []
  for (const source of sources.values()) {
    if (!ctx.isModuleEnabled(source.moduleId)) continue
    entries.push(...(await source.list(db, ctx, range)))
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}
