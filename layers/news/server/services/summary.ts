import { eq } from 'drizzle-orm'
import type { AiProvider } from '../../../assistant/server/providers/types'
import { runAi } from '../../../assistant/server/services/ai'
import type { ContextItem } from '../../../assistant/shared/data-policy'
import type { Database } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import type { Env } from '../../../core/server/env'
import type { RequestContext } from '../../../core/server/services/context'
import { invalid } from '../../../core/shared/errors'
import { suggestDeadline } from '../../shared/deadline'
import type { NewsItemDto } from '../../shared/schemas'
import { SUMMARY_MAX } from '../../shared/schemas'
import { newsItem } from '../db/schema'
import { newsSummaryPrompt } from '../prompts/news-summary'
import type { Fetcher } from './fetcher'
import { pageText, truncate } from './html'
import { getItem, loadItem } from './items'

/** Text of the linked page the model reads at most – it is never stored. */
export const PAGE_TEXT_MAX = 8000

/** Readable text of the item's page, or `''` when it cannot be fetched. */
export async function readPage(fetcher: Fetcher, url: string): Promise<string> {
  try {
    const page = await fetcher(url, { accept: 'html' })
    if (page.status !== 200) return ''
    const text =
      /html/i.test(page.contentType) || /<html/i.test(page.body.slice(0, 2000))
        ? pageText(page.body)
        : page.body
    return truncate(text, PAGE_TEXT_MAX)
  } catch {
    return ''
  }
}

/**
 * Summary of a public text through the assistant's gateway (data class
 * `knowledge`), acting for `ctx`. `null` when the organization does not let
 * the model see the knowledge class or the model refused.
 */
export async function summarizeNews(
  db: Database,
  ctx: RequestContext,
  env: Env,
  input: { itemId: string; title: string; text: string },
  options: { provider?: AiProvider } = {},
): Promise<string | null> {
  const context: ContextItem[] = [
    {
      dataClass: 'knowledge',
      ref: { type: 'news_item', id: input.itemId },
      title: input.title,
      text: input.text,
    },
  ]
  const result = await runAi(db, ctx, env, {
    purpose: 'news_summary',
    prompt: newsSummaryPrompt,
    context,
    provider: options.provider,
    maxTokens: 300,
    // The summary is kept for the whole advisory team: its default language (M7).
    locale: ctx.organization.defaultLocale,
    requires: (allowed) => allowed.length > 0,
    build: (allowed) => ({
      messages: [
        {
          role: 'user',
          content: `<meldung>\nTitel: ${input.title}\n\n${allowed.map((item) => item.text).join('\n\n')}\n</meldung>\n\nFasse die Meldung zusammen.`,
        },
      ],
      hint: { kind: 'summary', title: input.title, text: input.text },
    }),
  })
  if (result.skipped || result.refused) return null
  const text = result.text.trim()
  return text ? truncate(text, SUMMARY_MAX) : null
}

/**
 * „Zusammenfassen“ on an item: reads the linked page (not stored), asks the
 * model and suggests a deadline if the item has none yet.
 */
export async function summarizeItem(
  db: Database,
  ctx: RequestContext,
  env: Env,
  itemId: string,
  deps: { fetcher: Fetcher; today: string; provider?: AiProvider },
): Promise<NewsItemDto> {
  ctx.authorize('news.item.manage')
  const item = await withTenant(db, ctx.scope, (tx) => loadItem(tx, itemId))
  const page = await readPage(deps.fetcher, item.url)
  const text = [item.excerpt, page].filter(Boolean).join('\n\n')
  if (!text) throw invalid('news_summary_no_text')
  const summary = await summarizeNews(
    db,
    ctx,
    env,
    { itemId, title: item.title, text },
    { provider: deps.provider },
  )
  if (!summary) throw invalid('news_summary_unavailable')
  const deadline = item.deadline ?? suggestDeadline(`${item.title}\n${text}`, deps.today)
  return withTenant(db, ctx.scope, async (tx) => {
    await tx
      .update(newsItem)
      .set({ summary, summarizedAt: new Date(), deadline })
      .where(eq(newsItem.id, itemId))
    return getItem(tx, ctx, itemId)
  })
}
