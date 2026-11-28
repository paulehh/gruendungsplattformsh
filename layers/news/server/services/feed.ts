import { XMLParser } from 'fast-xml-parser'
import { DomainError } from '../../../core/shared/errors'
import { htmlToText, normalizeUrl, truncate } from './html'

/**
 * Reads RSS 2.0, RSS 1.0 (RDF) and Atom feeds. Pure, no I/O. Documents that
 * declare their own entities are refused before parsing (ADR 0019).
 */

export interface FeedEntry {
  title: string
  url: string
  /** Plain text, at most `EXCERPT_MAX` characters. */
  excerpt: string
  publishedAt: Date | null
}

export const EXCERPT_MAX = 500
/** More entries than this in one feed are ignored (newest first in practice). */
export const FEED_ENTRY_LIMIT = 50

const ARRAYS = new Set(['item', 'entry', 'link'])

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  ignoreDeclaration: true,
  ignorePiTags: true,
  processEntities: true,
  isArray: (name, _path, _leaf, isAttribute) => !isAttribute && ARRAYS.has(name),
})

type Node = Record<string, unknown>

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Text content of an element that may carry attributes (`{ '#text', '@_type' }`). */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  if (Array.isArray(value)) return textOf(value[0])
  if (isNode(value)) return textOf(value['#text'])
  return ''
}

function dateOf(value: unknown): Date | null {
  const text = textOf(value).trim()
  if (!text) return null
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}

function entry(
  title: unknown,
  href: string | null,
  description: unknown,
  published: unknown,
  base: string,
): FeedEntry | null {
  const url = href ? normalizeUrl(href, base) : null
  const text = htmlToText(textOf(title)).replace(/\n/g, ' ')
  if (!url || !text) return null
  return {
    title: truncate(text, 300),
    url,
    excerpt: truncate(htmlToText(textOf(description)).replace(/\n/g, ' '), EXCERPT_MAX),
    publishedAt: dateOf(published),
  }
}

/** Atom: the `alternate` link (or the first without `rel`). */
function atomLink(links: unknown): string | null {
  const list = Array.isArray(links) ? links : [links]
  const nodes = list.filter(isNode)
  const alternate =
    nodes.find((link) => link['@_rel'] === 'alternate') ?? nodes.find((link) => !link['@_rel'])
  const href = alternate?.['@_href']
  return typeof href === 'string' ? href : null
}

function rssLink(item: Node): string | null {
  const link = textOf(item.link).trim()
  if (link) return link
  // A permalink guid is the item's address.
  const guid = item.guid
  if (isNode(guid) && guid['@_isPermaLink'] === 'false') return null
  const text = textOf(guid).trim()
  return /^https?:\/\//i.test(text) ? text : null
}

export function parseFeed(xml: string, feedUrl: string): FeedEntry[] {
  if (/<!ENTITY/i.test(xml)) throw new DomainError('news_feed_invalid', 422)
  let document: Node
  try {
    document = parser.parse(xml) as Node
  } catch {
    throw new DomainError('news_feed_invalid', 422)
  }

  const entries: Array<FeedEntry | null> = []
  const rss = document.rss
  const rdf = document.RDF
  const atom = document.feed
  if (isNode(rss) && isNode(rss.channel)) {
    const items = (rss.channel.item ?? []) as unknown[]
    for (const item of items.filter(isNode).slice(0, FEED_ENTRY_LIMIT)) {
      entries.push(
        entry(
          item.title,
          rssLink(item),
          item.description ?? item.encoded,
          item.pubDate ?? item.date,
          feedUrl,
        ),
      )
    }
  } else if (isNode(rdf)) {
    const items = (rdf.item ?? []) as unknown[]
    for (const item of items.filter(isNode).slice(0, FEED_ENTRY_LIMIT)) {
      entries.push(
        entry(item.title, textOf(item.link) || null, item.description, item.date, feedUrl),
      )
    }
  } else if (isNode(atom)) {
    const items = (atom.entry ?? []) as unknown[]
    for (const item of items.filter(isNode).slice(0, FEED_ENTRY_LIMIT)) {
      entries.push(
        entry(
          item.title,
          atomLink(item.link),
          item.summary ?? item.content,
          item.published ?? item.updated,
          feedUrl,
        ),
      )
    }
  } else {
    throw new DomainError('news_feed_invalid', 422)
  }

  const seen = new Set<string>()
  return entries.filter((value): value is FeedEntry => {
    if (!value || seen.has(value.url)) return false
    seen.add(value.url)
    return true
  })
}
