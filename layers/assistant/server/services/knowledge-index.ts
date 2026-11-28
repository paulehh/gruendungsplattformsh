/** Queue of the indexing runs for the semantic search (one per organization at a time). */
export const KNOWLEDGE_INDEX_JOB = 'assistant.knowledge-index'

export interface KnowledgeIndexJob {
  organizationId: string
  /** The person the run acts for (the editor who changed articles, or the admin). */
  userId: string
}
