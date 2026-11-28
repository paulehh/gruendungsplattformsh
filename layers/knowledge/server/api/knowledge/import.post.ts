import { importRequestSchema } from '../../../shared/schemas'
import { requestKnowledgeIndexing } from '../../services/embedder'
import { runImport } from '../../services/import'

/**
 * Article import from JSON/CSV. `dryRun: true` (default) returns a preview
 * with per-row validation, `dryRun: false` writes and returns the counts;
 * the vectors of the new articles are computed after the commit.
 */
export default defineContextHandler(
  { module: 'knowledge', access: 'knowledge.import.run' },
  async ({ event, ctx }) => {
    const input = await parseBody(event, importRequestSchema)
    const result = await withTenant(ctx.scope, async (db) => {
      const outcome = await runImport(db, ctx, input)
      if (!outcome.dryRun && !outcome.fileError) {
        await writeAudit(db, ctx, {
          action: 'knowledge.import.run',
          entityType: 'knowledge_article',
          meta: {
            format: input.format,
            created: outcome.created,
            updated: outcome.updated,
            skipped: outcome.skipped,
          },
        })
      }
      return outcome
    })
    if (!result.dryRun && !result.fileError) await requestKnowledgeIndexing(ctx)
    return result
  },
)
