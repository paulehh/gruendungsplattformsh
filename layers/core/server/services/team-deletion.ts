import { eq } from 'drizzle-orm'
import { conflict } from '../../shared/errors'
import type { Tx } from '../db/client'
import { team } from '../db/schema'
import { recordAudit } from './audit'
import type { RequestContext } from './context'
import { requireTeamAccess } from './teams'

/**
 * Deleting a founding team (M3, T14): admins delete archived teams for good.
 * Every table of every module hangs on the team with a cascading foreign key,
 * so one statement removes all rows. Files live outside the database: modules
 * with files register a source that names the storage keys of a team; the
 * caller deletes them after the commit (ADR 0022).
 */
export type TeamFileSource = (db: Tx, teamId: string) => Promise<string[]>

const fileSources: TeamFileSource[] = []

export function registerTeamFileSource(source: TeamFileSource): void {
  fileSources.push(source)
}

/** For tests. */
export function clearTeamFileSources(): void {
  fileSources.length = 0
}

export const TEAM_DELETED_ACTION = 'core.team.deleted'

/** Deletes the team with all its data; returns the storage keys to delete after the commit. */
export async function deleteTeam(db: Tx, ctx: RequestContext, teamId: string): Promise<string[]> {
  // 404 for unknown teams and other organizations, 403 for everyone but admins.
  await requireTeamAccess(db, ctx, teamId, 'core.team.delete')
  const [row] = await db.select({ status: team.status }).from(team).where(eq(team.id, teamId))
  if (row?.status !== 'archived') throw conflict('team_not_archived')

  const files: string[] = []
  for (const source of fileSources) files.push(...(await source(db, teamId)))
  await db.delete(team).where(eq(team.id, teamId))
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: TEAM_DELETED_ACTION,
    entityType: 'team',
    entityId: teamId,
    meta: { files: files.length },
  })
  return files
}
