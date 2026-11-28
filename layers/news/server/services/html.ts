/**
 * Plain text and links from HTML of foreign pages (ADR 0019). Deliberately
 * small: the result is only ever shown as text, never rendered as HTML, so it
 * has to be readable, not exact. Pure functions, no I/O.
 */

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  shy: '',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  euro: '€',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  bdquo: '„',
  ldquo: '“',
  rdquo: '”',
  sbquo: '‚',
  lsquo: '‘',
  rsquo: '’',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  middot: '·',
  bull: '•',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  aacute: 'á',
  ccedil: 'ç',
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    if (name[0] === '#') {
      const code =
        name[1] === 'x' || name[1] === 'X'
          ? Number.parseInt(name.slice(2), 16)
          : Number.parseInt(name.slice(1), 10)
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : ''
    }
    return NAMED[name] ?? entity
  })
}

const DROP_ALWAYS = ['script', 'style', 'noscript', 'template', 'svg', 'iframe', 'object']
/** Page furniture that is not part of the content. */
const DROP_FURNITURE = ['nav', 'header', 'footer', 'aside', 'form']
const BLOCK =
  /<\/?(p|div|br|li|ul|ol|h[1-6]|tr|table|section|article|main|dd|dt|dl|blockquote)\b[^>]*>/gi

const dropElements = (html: string, names: readonly string[]) =>
  names.reduce(
    (text, name) => text.replace(new RegExp(`<${name}\\b[\\s\\S]*?</${name}\\s*>`, 'gi'), ' '),
    html,
  )

export const collapse = (text: string) =>
  text
    .replace(/[ \t\f\v\u00a0]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()

/** Text of an HTML fragment (e.g. a feed description): tags removed, entities decoded. */
export function htmlToText(html: string): string {
  const cleaned = dropElements(html.replace(/<!--[\s\S]*?-->/g, ' '), DROP_ALWAYS)
  // Only what looks like a tag: `<2027>` or `a < b` stay text, as in a browser.
  const stripped = cleaned.replace(BLOCK, '\n').replace(/<\/?[a-z][^>]*>|<![^>]*>/gi, ' ')
  return collapse(decodeEntities(stripped))
}

/**
 * Readable text of a whole page: the `<main>` or `<article>` region if there
 * is one, without navigation, header and footer.
 */
export function pageText(html: string): string {
  const body = html.replace(/<!--[\s\S]*?-->/g, ' ')
  const region =
    body.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i)?.[1] ??
    body.match(/<article\b[^>]*>([\s\S]*?)<\/article\s*>/i)?.[1] ??
    body.match(/<body\b[^>]*>([\s\S]*?)(<\/body\s*>|$)/i)?.[1] ??
    body
  return htmlToText(dropElements(region, DROP_FURNITURE))
}

/** Shortens to at most `max` characters at a word boundary. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()} …`
}

const TRACKING = /^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid)$/i

/**
 * Absolute `http(s)` address without fragment and tracking parameters, or
 * `null` for anything else (mailto:, javascript:, broken addresses).
 */
export function normalizeUrl(href: string, base?: string): string | null {
  let url: URL
  try {
    url = new URL(href.trim(), base)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.username || url.password) return null
  url.hash = ''
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING.test(key)) url.searchParams.delete(key)
  }
  return url.toString()
}

export interface PageLink {
  url: string
  text: string
}

const HREF = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i

/** Links of a page with their text, in order, each address once; the page itself excluded. */
export function extractLinks(html: string, pageUrl: string): PageLink[] {
  const body = dropElements(html.replace(/<!--[\s\S]*?-->/g, ' '), DROP_ALWAYS)
  const self = normalizeUrl(pageUrl)
  const seen = new Set<string>()
  const links: PageLink[] = []
  for (const match of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const attributes = match[1]!
    const href = attributes.match(HREF)
    const raw = href?.[1] ?? href?.[2] ?? href?.[3]
    if (!raw || raw.startsWith('#')) continue
    const url = normalizeUrl(decodeEntities(raw), pageUrl)
    if (!url || url === self || seen.has(url)) continue
    const text = collapse(htmlToText(match[2]!).replace(/\n/g, ' '))
    // Icons, "mehr", "weiter": too short to tell what the link is about.
    if (text.length < 8) continue
    seen.add(url)
    links.push({ url, text: truncate(text, 300) })
  }
  return links
}
