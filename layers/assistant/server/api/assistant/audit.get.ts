import { z } from 'zod'
import { listAiAudit } from '../../services/settings'

const querySchema = z.object({ page: z.coerce.number().int().min(1).default(1) })

export default defineApiHandler(
  { module: 'assistant', access: 'assistant.audit.read' },
  ({ event, ctx, db }) => {
    const { page } = parseQuery(event, querySchema)
    return listAiAudit(db, ctx, { page, pageSize: 25 })
  },
)
