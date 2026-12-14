import { asc } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { team } from '../../../core/server/db/schema'
import { recordAudit } from '../../../core/server/services/audit'
import type { RequestContext } from '../../../core/server/services/context'
import type { DownloadFile } from '../../../core/server/services/download'
import { requireTeamAccess, teamCondition } from '../../../core/server/services/teams'
import type { ExportableTeamDto, PackageSummaryDto } from '../../shared/schemas'
import { buildPackage, summarize } from './package'
import { collectTeam, TEAM_EXPORT_ACTION } from './sources'

/**
 * Team package (J4): everything about one founding team that the caller may
 * read – founders their own team, the advisory team any team. Each source
 * decides what the caller sees; the download is logged.
 */

export async function listExportableTeams(
  db: Tx,
  ctx: RequestContext,
): Promise<ExportableTeamDto[]> {
  const scope = ctx.teamScope(TEAM_EXPORT_ACTION)
  return db
    .select({ id: team.id, name: team.name, status: team.status })
    .from(team)
    .where(teamCondition(scope, team.id))
    .orderBy(asc(team.name), asc(team.id))
}

export async function previewTeamPackage(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<PackageSummaryDto> {
  const found = await requireTeamAccess(db, ctx, teamId, TEAM_EXPORT_ACTION)
  const part = await collectTeam(db, ctx, teamId)
  return { about: { id: found.id, name: found.name }, tables: summarize(part) }
}

export async function createTeamPackage(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  now = new Date(),
): Promise<DownloadFile> {
  // 404 for unknown teams (or other organizations), 403 for other teams.
  const found = await requireTeamAccess(db, ctx, teamId, TEAM_EXPORT_ACTION)
  const part = await collectTeam(db, ctx, teamId)
  const file = buildPackage({
    kind: 'team',
    about: { id: found.id, name: found.name },
    organization: { id: ctx.organization.id, name: ctx.organization.name },
    createdBy: { id: ctx.user.id, name: ctx.user.name },
    createdAt: now,
    locale: ctx.locale,
    part,
  })
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'transfer.team_export.created',
    entityType: 'team',
    entityId: teamId,
    meta: { tables: part.tables.filter((table) => table.rows.length).length },
  })
  return file
}
