import { useEnv } from '#layers/core/server/env'
import { DomainError } from '#layers/core/shared/errors'
import { todayKey } from '#layers/core/shared/time'
import { summarizeItem } from '../../../../services/summary'
import { createNewsFetcher } from '../../../../utils/news-fetcher'

/**
 * Summarizes an item with the organization's model (data class `knowledge`).
 * No open transaction: the page fetch and the model call run outside one.
 */
export default defineContextHandler(
  { module: 'news', access: 'news.item.manage' },
  ({ event, ctx }) => {
    const env = useEnv()
    assertRateLimit(`ai:${ctx.user.id}`, env.AI_RATE_LIMIT_MAX)
    // Summaries come from the assistant's model.
    if (!ctx.isModuleEnabled('assistant')) throw new DomainError('module_disabled', 404)
    return summarizeItem(useDb(), ctx, env, uuidParam(event, 'id'), {
      fetcher: createNewsFetcher(),
      today: todayKey(),
    })
  },
)
