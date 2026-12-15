import { faqListQuerySchema } from '../../../shared/schemas'
import { listFaq } from '../../services/faq'

/** Cheat sheet of the advisory team (D9): questions and answers by category. */
export default defineApiHandler(
  { module: 'knowledge', access: 'knowledge.faq.read' },
  ({ event, ctx, db }) => listFaq(db, ctx, parseQuery(event, faqListQuerySchema)),
)
