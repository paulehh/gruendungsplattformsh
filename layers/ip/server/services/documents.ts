import { count, eq } from 'drizzle-orm'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { conflict, notFound } from '../../../core/shared/errors'
import { DOCUMENTS_PER_RIGHT } from '../../shared/rights'
import { ipDocument, ipRight } from '../db/schema'
import { loadRight } from './rights'

/**
 * Documents of a right. The file itself lives in the file storage; these
 * functions only handle the record and the rights. Handlers write and delete
 * the files around them (storage is a Nitro utility).
 */

/** Checks that the actor may attach another document; call before reading the upload. */
export async function assertCanAddDocument(
  db: Tx,
  ctx: RequestContext,
  rightId: string,
): Promise<void> {
  await loadRight(db, ctx, rightId, 'ip.right.manage')
  const [existing] = await db
    .select({ total: count() })
    .from(ipDocument)
    .where(eq(ipDocument.rightId, rightId))
  if ((existing?.total ?? 0) >= DOCUMENTS_PER_RIGHT) throw conflict('ip_document_limit_reached')
}

export async function addDocument(
  db: Tx,
  ctx: RequestContext,
  rightId: string,
  file: { name: string; fileKey: string; mime: string; sizeBytes: number },
): Promise<{ id: string }> {
  await assertCanAddDocument(db, ctx, rightId)
  const [row] = await db
    .insert(ipDocument)
    .values({
      organizationId: ctx.organization.id,
      rightId,
      name: file.name,
      fileKey: file.fileKey,
      mime: file.mime,
      sizeBytes: file.sizeBytes,
      uploadedBy: ctx.user.id,
    })
    .returning({ id: ipDocument.id })
  return row!
}

async function loadDocument(
  db: Tx,
  ctx: RequestContext,
  documentId: string,
  action: 'ip.right.read' | 'ip.right.manage',
) {
  const [row] = await db
    .select({ document: ipDocument, teamId: ipRight.teamId })
    .from(ipDocument)
    .innerJoin(ipRight, eq(ipRight.id, ipDocument.rightId))
    .where(eq(ipDocument.id, documentId))
  if (!row) throw notFound('ip_document_not_found')
  ctx.authorize(action, { teamId: row.teamId })
  return row.document
}

/** Metadata for a download: storage key, name and the verified content type. */
export async function getDocumentForDownload(
  db: Tx,
  ctx: RequestContext,
  documentId: string,
): Promise<{ fileKey: string; name: string; mime: string }> {
  const document = await loadDocument(db, ctx, documentId, 'ip.right.read')
  return { fileKey: document.fileKey, name: document.name, mime: document.mime }
}

/** Deletes the record and returns the storage key; the caller removes the file. */
export async function deleteDocument(
  db: Tx,
  ctx: RequestContext,
  documentId: string,
): Promise<string> {
  const document = await loadDocument(db, ctx, documentId, 'ip.right.manage')
  await db.delete(ipDocument).where(eq(ipDocument.id, documentId))
  return document.fileKey
}
