import { modules } from '#gp/modules'
import { useEnv } from '#layers/core/server/env'
import { buildContextForUser } from '#layers/core/server/services/context'
import { enqueueJob, jobsRunning, registerJob } from '#layers/core/server/services/jobs'
import { registerKnowledgeEmbedder } from '#layers/knowledge/server/services/embedder'
import { embedQuery, runKnowledgeIndexing } from '../services/embeddings'
import { KNOWLEDGE_INDEX_JOB, type KnowledgeIndexJob } from '../services/knowledge-index'

/**
 * Semantic search (ADR 0016): the assistant computes the vectors for the
 * knowledge base. Changes to articles queue one indexing run per
 * organization (policy `stately`), acting for the person who changed them.
 */
export default defineNitroPlugin(() => {
  registerKnowledgeEmbedder({
    embedQuery: (ctx, text) => embedQuery(useDb(), ctx, useEnv(), text),
    async requestIndexing(ctx) {
      if (!jobsRunning()) {
        logger.warn('assistant.index.jobs_disabled', { organizationId: ctx.organization.id })
        return
      }
      await enqueueJob<KnowledgeIndexJob>(
        KNOWLEDGE_INDEX_JOB,
        { organizationId: ctx.organization.id, userId: ctx.user.id },
        { singletonKey: ctx.organization.id },
      )
    },
  })

  registerJob<KnowledgeIndexJob>({
    name: KNOWLEDGE_INDEX_JOB,
    policy: 'stately',
    async handler({ organizationId, userId }) {
      const db = useDb()
      const ctx = await buildContextForUser(db, modules, userId, organizationId)
      if (!ctx) return
      const result = await runKnowledgeIndexing({ db, ctx, env: useEnv() })
      logger.info('assistant.index.done', { organizationId, ...result })
      if (result.remaining) {
        await enqueueJob<KnowledgeIndexJob>(
          KNOWLEDGE_INDEX_JOB,
          { organizationId, userId },
          { singletonKey: organizationId },
        )
      }
    },
  })
})
