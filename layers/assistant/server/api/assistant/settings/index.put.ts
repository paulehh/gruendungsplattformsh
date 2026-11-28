import { useEnv } from '#layers/core/server/env'
import { requestKnowledgeIndexing } from '#layers/knowledge/server/services/embedder'
import { settingsUpdateSchema } from '../../../../shared/types'
import { updateAiSettings } from '../../../services/settings'

/** Saves provider, matrix and semantic search; a changed model is indexed after the commit. */
export default defineContextHandler(
  { module: 'assistant', access: 'assistant.settings.manage' },
  async ({ event, ctx }) => {
    const input = await parseBody(event, settingsUpdateSchema)
    const settings = await withTenant(ctx.scope, async (db) => {
      const saved = await updateAiSettings(db, ctx, useEnv(), input)
      await writeAudit(db, ctx, {
        action: 'assistant.settings.updated',
        entityType: 'ai_settings',
        meta: {
          providerId: saved.providerId,
          embeddingProviderId: saved.embedding.choice,
          pseudonymize: saved.pseudonymize,
        },
      })
      return saved
    })
    if (
      settings.embedding.coverage &&
      settings.embedding.coverage.embedded < settings.embedding.coverage.total
    ) {
      await requestKnowledgeIndexing(ctx)
    }
    return settings
  },
)
