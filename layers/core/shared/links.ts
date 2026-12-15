import { z } from 'zod'

/**
 * Links to files elsewhere (N1), e.g. a meeting protocol in the Nextcloud of
 * the university. The platform stores title and address only and never
 * fetches anything: the browser opens the link in a new tab on click.
 */

export const LINK_URL_MAX = 2000
/** At most this many links per team, task or note. */
export const LINK_LIMIT = 50

/** Only `https:` and no user name or password in the address. */
export const linkUrlSchema = z
  .url({ protocol: /^https$/, normalize: true, error: 'invalid_url' })
  .max(LINK_URL_MAX)
  .refine(
    (value) => {
      // Zod runs this check even after the format check failed.
      if (!URL.canParse(value)) return true
      const url = new URL(value)
      return !url.username && !url.password
    },
    { error: 'invalid_url' },
  )

export const linkCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  url: z.string().trim().pipe(linkUrlSchema),
})
export type LinkCreateInput = z.input<typeof linkCreateSchema>

export interface LinkDto {
  id: string
  title: string
  url: string
  createdAt: string
  /** The caller may remove the link (rights of the object, founders only their own links). */
  removable: boolean
}

/** Host name shown next to the title, so everyone sees where a link leads. */
export function linkHost(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}
