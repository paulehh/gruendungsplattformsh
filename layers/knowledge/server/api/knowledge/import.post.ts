import { importRequestSchema } from '../../../shared/schemas'
import { runImport } from '../../services/import'

/**
 * Article import from JSON/CSV. `dryRun: true` (default) returns a preview
 * with per-row validation, `dryRun: false` writes and returns the counts.
 */
export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.import.run' },
  async ({ event, ctx, db }) => {
    const input = await parseBody(event, importRequestSchema)
    const result = await runImport(db, ctx, input)
    if (!result.dryRun && !result.fileError) {
      await writeAudit(db, ctx, {
        action: 'knowledge.import.run',
        entityType: 'knowledge_article',
        meta: {
          format: input.format,
          created: result.created,
          updated: result.updated,
          skipped: result.skipped,
        },
      })
    }
    return result
  },
)
