import { enqueueJob, jobsRunning } from '#layers/core/server/services/jobs'
import { DomainError } from '#layers/core/shared/errors'
import type { KnowledgeIndexJob } from '../../../services/knowledge-index'
import { KNOWLEDGE_INDEX_JOB } from '../../../services/knowledge-index'

/** Queues an indexing run for the semantic search, acting for the admin. */
export default defineContextHandler(
  { module: 'assistant', access: 'assistant.settings.manage' },
  async ({ event, ctx }) => {
    if (!ctx.isModuleEnabled('knowledge')) throw new DomainError('module_disabled', 404)
    if (!jobsRunning()) throw new DomainError('jobs_unavailable', 503)
    ctx.authorize('knowledge.article.manage')
    const id = await enqueueJob<KnowledgeIndexJob>(
      KNOWLEDGE_INDEX_JOB,
      { organizationId: ctx.organization.id, userId: ctx.user.id },
      { singletonKey: ctx.organization.id },
    )
    setResponseStatus(event, 202)
    // `null`: a run is already waiting – it will pick up everything.
    return { queued: id !== null }
  },
)
