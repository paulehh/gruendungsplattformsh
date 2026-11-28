import { HIGHLIGHT_END, HIGHLIGHT_START } from './schemas'

/** Plain-text helpers for excerpts. Output is text, never HTML. */

/** Removes the most common Markdown syntax so excerpts read like prose. */
export function markdownToPlain(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[*_`~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Cuts text at a word boundary and adds an ellipsis when something was removed. */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  const cut = text.slice(0, maxLength)
  // The cut may already sit exactly at the end of a word.
  const space = text[maxLength] === ' ' ? maxLength : cut.lastIndexOf(' ')
  return `${(space > maxLength * 0.6 ? cut.slice(0, space) : cut).trimEnd()} …`
}

export function stripHighlight(text: string): string {
  return text.replaceAll(HIGHLIGHT_START, '').replaceAll(HIGHLIGHT_END, '')
}

export interface HighlightSegment {
  text: string
  highlighted: boolean
}

/** Splits an excerpt with highlight markers into segments for safe rendering. */
export function splitHighlight(text: string): HighlightSegment[] {
  const segments: HighlightSegment[] = []
  let rest = text
  while (rest.length > 0) {
    const start = rest.indexOf(HIGHLIGHT_START)
    if (start === -1) {
      segments.push({ text: stripHighlight(rest), highlighted: false })
      break
    }
    if (start > 0) segments.push({ text: rest.slice(0, start), highlighted: false })
    const end = rest.indexOf(HIGHLIGHT_END, start + 1)
    if (end === -1) {
      segments.push({ text: stripHighlight(rest.slice(start + 1)), highlighted: false })
      break
    }
    segments.push({ text: rest.slice(start + 1, end), highlighted: true })
    rest = rest.slice(end + 1)
  }
  return segments.filter((segment) => segment.text !== '')
}
