import { and, asc, count, eq } from 'drizzle-orm'
import type { z } from 'zod'
import { conflict, notFound } from '../../shared/errors'
import type { LinkDto, linkCreateSchema } from '../../shared/links'
import { LINK_LIMIT } from '../../shared/links'
import type { Tx } from '../db/client'
import { link } from '../db/schema'
import type { RequestContext } from './context'
import { requireTeamAccess } from './teams'

/**
 * Links to files elsewhere (N1). The platform stores title and address and
 * never fetches the target. Rights follow the object: team links like the
 * team (`core.team.read`, `core.team.manage`), task links like the task
 * (`tasks.ts`), note links like the note (crm).
 */

export type LinkInput = z.output<typeof linkCreateSchema>

interface LinkRow {
  id: string
  title: string
  url: string
  createdAt: Date
}

export function toLinkDto(row: LinkRow, removable: boolean): LinkDto {
  return {
    id: row.id,
    title: row.title,
    url: row.url,
    createdAt: row.createdAt.toISOString(),
    removable,
  }
}

/**
 * Founders may remove the links they added themselves; everybody else who
 * may change the object may remove any of its links.
 */
export function mayRemoveOwnLink(
  ctx: RequestContext,
  createdBy: string | null,
  mayChangeObject: boolean,
): boolean {
  if (!mayChangeObject) return false
  return ctx.actor.role !== 'founder' || createdBy === ctx.user.id
}

/** Throws `link_limit` when an object already has the maximum number of links. */
export function assertBelowLinkLimit(existing: number): void {
  if (existing >= LINK_LIMIT) throw conflict('link_limit')
}

export async function listTeamLinks(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
): Promise<LinkDto[]> {
  await requireTeamAccess(db, ctx, teamId, 'core.team.read')
  const removable = ctx.can('core.team.manage', { teamId })
  const rows = await db
    .select()
    .from(link)
    .where(eq(link.teamId, teamId))
    .orderBy(asc(link.createdAt), asc(link.id))
  return rows.map((row) => toLinkDto(row, removable))
}

export async function addTeamLink(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  input: LinkInput,
): Promise<LinkDto> {
  await requireTeamAccess(db, ctx, teamId, 'core.team.manage')
  const [existing] = await db.select({ n: count() }).from(link).where(eq(link.teamId, teamId))
  assertBelowLinkLimit(existing?.n ?? 0)
  const [row] = await db
    .insert(link)
    .values({
      organizationId: ctx.organization.id,
      teamId,
      title: input.title,
      url: input.url,
      createdBy: ctx.user.id,
    })
    .returning()
  return toLinkDto(row!, true)
}

export async function removeTeamLink(
  db: Tx,
  ctx: RequestContext,
  teamId: string,
  linkId: string,
): Promise<void> {
  await requireTeamAccess(db, ctx, teamId, 'core.team.manage')
  const removed = await db
    .delete(link)
    .where(and(eq(link.id, linkId), eq(link.teamId, teamId)))
    .returning({ id: link.id })
  if (!removed.length) throw notFound('link_not_found')
}
