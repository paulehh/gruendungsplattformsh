/**
 * Fills `{name}` placeholders (vue-i18n syntax) in texts that are used outside
 * the browser – e-mails, calendar feeds. The texts themselves live in the
 * layer's de.json like every other text; unknown placeholders stay as they are.
 */
export function fill(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  )
}

/** File name part from a name: lowercase ASCII, umlauts spelled out, at most 60 characters. */
export function fileSlug(name: string, fallback = 'export'): string {
  const slug = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug.slice(0, 60).replace(/-+$/, '') || fallback
}
