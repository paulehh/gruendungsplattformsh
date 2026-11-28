/**
 * Splits a Markdown article into retrieval chunks of roughly 800–1200
 * characters. Paragraphs are never torn apart (unless one alone is too long)
 * and section headings travel with their text, so every chunk is readable on
 * its own. Pure and deterministic: the same article always yields the same
 * chunks.
 */

export interface ArticleChunk {
  position: number
  /** "Article title – first section heading": context for search ranking. */
  heading: string
  /** Markdown; later sections inside the chunk keep their `## heading` line. */
  content: string
}

export const CHUNK_TARGET_LENGTH = 1000
export const CHUNK_MAX_LENGTH = 1200

const HEADING = /^#{1,6}\s+(.*?)\s*#*\s*$/

interface Block {
  /** Heading of the section the block belongs to ('' before the first heading). */
  section: string
  text: string
}

/** Breaks an overlong paragraph at sentence ends, then at spaces, then hard. */
function splitLongText(text: string): string[] {
  const parts: string[] = []
  let rest = text.trim()
  while (rest.length > CHUNK_MAX_LENGTH) {
    const window = rest.slice(0, CHUNK_MAX_LENGTH)
    const sentenceEnd = Math.max(
      window.lastIndexOf('. '),
      window.lastIndexOf('! '),
      window.lastIndexOf('? '),
      window.lastIndexOf('\n'),
    )
    const space = window.lastIndexOf(' ')
    const cut =
      sentenceEnd > CHUNK_MAX_LENGTH / 2
        ? sentenceEnd + 1
        : space > CHUNK_MAX_LENGTH / 2
          ? space
          : CHUNK_MAX_LENGTH
    parts.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) parts.push(rest)
  return parts
}

/** Paragraph blocks in document order; a section's first block carries its heading line. */
function toBlocks(body: string): Block[] {
  const blocks: Block[] = []
  let section = ''
  let pendingHeading = ''
  let paragraph: string[] = []
  let inCode = false

  const flush = () => {
    const text = paragraph.join('\n').trim()
    paragraph = []
    if (!text) return
    for (const part of splitLongText(text)) {
      blocks.push({ section, text: pendingHeading ? `## ${pendingHeading}\n\n${part}` : part })
      pendingHeading = ''
    }
  }

  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.trimStart().startsWith('```')) inCode = !inCode
    const heading = inCode ? null : HEADING.exec(line)
    if (heading) {
      flush()
      // A heading without text of its own is kept as a block, not dropped.
      if (pendingHeading) blocks.push({ section, text: `## ${pendingHeading}` })
      section = heading[1] ?? ''
      pendingHeading = section
    } else if (!inCode && line.trim() === '') {
      flush()
    } else {
      paragraph.push(line)
    }
  }
  flush()
  if (pendingHeading) blocks.push({ section, text: `## ${pendingHeading}` })
  return blocks
}

export function chunkArticle(title: string, body: string): ArticleChunk[] {
  const chunks: ArticleChunk[] = []
  let current: { section: string; text: string } | null = null

  const push = () => {
    if (!current) return
    chunks.push({
      position: chunks.length,
      heading: current.section ? `${title} – ${current.section}` : title,
      content: current.text,
    })
    current = null
  }

  for (const block of toBlocks(body)) {
    if (current && current.text.length + block.text.length + 2 > CHUNK_TARGET_LENGTH) push()
    if (current) current.text = `${current.text}\n\n${block.text}`
    else current = { section: block.section, text: block.text }
  }
  push()
  return chunks
}
