import type { ExportSource } from '../../../transfer/server/services/sources'
import { asc, eq, or } from 'drizzle-orm'
import { localized } from '../../../core/shared/locale'
import { assertSubjectAccess } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { knowledgeArticle } from '../db/schema'

/**
 * Knowledge base in the subject access (ADR 0021): the articles a person
 * created or last edited. Articles belong to the organization, not to a
 * team, so there is no team part. Texts in the language of the caller (M7).
 */
const messages = localized({ de, en })

export const knowledgeExportSource: ExportSource = {
  id: 'knowledge',
  moduleId: 'knowledge',
  subjectColumns: ['knowledge_article.created_by', 'knowledge_article.updated_by'],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    const rows = await db
      .select()
      .from(knowledgeArticle)
      .where(
        or(
          eq(knowledgeArticle.createdBy, subject.userId),
          eq(knowledgeArticle.updatedBy, subject.userId),
        ),
      )
      .orderBy(asc(knowledgeArticle.createdAt), asc(knowledgeArticle.id))
    const k = messages(ctx.locale).knowledge
    const text = k.export.articles
    return {
      tables: [
        {
          id: 'knowledge.articles',
          title: text.title,
          columns: [
            { key: 'title', label: text.articleTitle },
            { key: 'type', label: text.type },
            { key: 'status', label: text.status },
            { key: 'relation', label: text.relation },
            { key: 'createdAt', label: text.createdAt, type: 'datetime' },
            { key: 'updatedAt', label: text.updatedAt, type: 'datetime' },
          ],
          rows: rows.map((row) => {
            const created = row.createdBy === subject.userId
            const edited = row.updatedBy === subject.userId
            return {
              title: row.title,
              type: k.type[row.type],
              status: k.status[row.status],
              relation:
                created && edited
                  ? text.relations.both
                  : created
                    ? text.relations.creator
                    : text.relations.editor,
              createdAt: row.createdAt.toISOString(),
              updatedAt: row.updatedAt.toISOString(),
            }
          }),
        },
      ],
    }
  },
}
