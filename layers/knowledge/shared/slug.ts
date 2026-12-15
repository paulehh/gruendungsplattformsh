/** URL slugs for articles and categories (German transliteration). */

const TRANSLITERATION: Record<string, string> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  ß: 'ss',
}

/** Slugs that would collide with fixed routes below /wissen. */
export const RESERVED_SLUGS = new Set(['neu', 'kategorien', 'import', 'spickzettel'])

export const MAX_SLUG_LENGTH = 80

export function slugify(input: string, fallback = 'artikel'): string {
  const slug = input
    .toLowerCase()
    .replace(/[äöüß]/g, (char) => TRANSLITERATION[char] ?? char)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, '')
  const base = slug || fallback
  return RESERVED_SLUGS.has(base) ? `${base}-${fallback}` : base
}

/**
 * Picks the first free slug: `base`, `base-2`, `base-3`, …
 * `taken` contains the slugs that already exist with this prefix.
 */
export function nextFreeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base
  for (let n = 2; n < 10_000; n++) {
    const suffix = `-${n}`
    const candidate = `${base.slice(0, MAX_SLUG_LENGTH - suffix.length)}${suffix}`
    if (!taken.has(candidate)) return candidate
  }
  throw new Error('No free slug found')
}
