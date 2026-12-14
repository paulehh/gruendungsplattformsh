import { and, asc, eq } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import { membership, organizationBranding, teamMember, user } from '../../../core/server/db/schema'
import { recordAudit } from '../../../core/server/services/audit'
import type { RequestContext } from '../../../core/server/services/context'
import type { DownloadFile } from '../../../core/server/services/download'
import { notFound } from '../../../core/shared/errors'
import { localized } from '../../../core/shared/locale'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type { PackageSummaryDto, SubjectOptionDto } from '../../shared/schemas'
import { buildPackage, summarize } from './package'
import type { ExportSubject } from './sources'
import { assertSubjectAccess, collectSubject } from './sources'

/**
 * Subject access (Art. 15 GDPR, J3): everything stored about one person of
 * the organization, from every module, as one package. Admins only; every
 * package is logged in the audit trail. Nothing is stored – the package is
 * built on request and goes straight to the browser – in the language of
 * the admin who creates it (M7).
 */
const messages = localized({ de, en })

/** Everyone with access to the organization, active or deactivated. */
export async function listSubjects(db: Tx, ctx: RequestContext): Promise<SubjectOptionDto[]> {
  assertSubjectAccess(ctx)
  return (
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: membership.role,
        status: membership.status,
      })
      .from(membership)
      .innerJoin(user, eq(user.id, membership.userId))
      // RLS lets a person read their own memberships everywhere (T7).
      .where(eq(membership.organizationId, ctx.organization.id))
      .orderBy(asc(user.name), asc(user.id))
  )
}

/** The person, if they belong (or belonged) to the organization; 404 otherwise. */
export async function loadSubject(
  db: Tx,
  ctx: RequestContext,
  userId: string,
): Promise<ExportSubject> {
  assertSubjectAccess(ctx)
  const [found] = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(and(eq(membership.userId, userId), eq(membership.organizationId, ctx.organization.id)))
  if (!found) throw notFound('subject_not_found')
  const teams = await db
    .select({ teamId: teamMember.teamId })
    .from(teamMember)
    .where(eq(teamMember.userId, userId))
  return {
    userId: found.id,
    name: found.name,
    email: found.email,
    teamIds: teams.map((row) => row.teamId),
  }
}

export async function previewSubjectAccess(
  db: Tx,
  ctx: RequestContext,
  userId: string,
): Promise<PackageSummaryDto> {
  const subject = await loadSubject(db, ctx, userId)
  const part = await collectSubject(db, ctx, subject)
  return { about: { id: subject.userId, name: subject.name }, tables: summarize(part) }
}

export async function createSubjectAccess(
  db: Tx,
  ctx: RequestContext,
  userId: string,
  now = new Date(),
): Promise<DownloadFile> {
  const subject = await loadSubject(db, ctx, userId)
  const part = await collectSubject(db, ctx, subject)
  const [branding] = await db
    .select({ privacyPolicy: organizationBranding.privacyPolicy })
    .from(organizationBranding)
  const file = buildPackage({
    kind: 'subject',
    about: { id: subject.userId, name: subject.name, email: subject.email },
    organization: { id: ctx.organization.id, name: ctx.organization.name },
    createdBy: { id: ctx.user.id, name: ctx.user.name },
    createdAt: now,
    locale: ctx.locale,
    part,
    documents: branding?.privacyPolicy.trim()
      ? [
          {
            path: messages(ctx.locale).transfer.package.files.privacyPolicy,
            text: branding.privacyPolicy,
          },
        ]
      : [],
  })
  await recordAudit(db, {
    organizationId: ctx.organization.id,
    actorId: ctx.user.id,
    action: 'transfer.subject_access.created',
    entityType: 'user',
    entityId: subject.userId,
    meta: { tables: part.tables.filter((table) => table.rows.length).length },
  })
  return file
}
