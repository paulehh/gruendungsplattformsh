import * as Y from 'yjs'
import type { Notice } from '../../shared/protocol'

/**
 * Documents with an open realtime session in this process (see rooms.ts).
 * HTTP writes merge the live state before saving and publish their result
 * afterwards, so a browser session and an HTTP call never overwrite each
 * other. With several app instances this needs a shared channel (ADR 0007).
 */
interface LiveEntry {
  doc: Y.Doc
  notify: (notice: Notice) => void
}

class LiveDocs {
  private readonly entries = new Map<string, LiveEntry>()

  register(boardId: string, doc: Y.Doc, notify: (notice: Notice) => void = () => {}): void {
    this.entries.set(boardId, { doc, notify })
  }

  unregister(boardId: string, doc: Y.Doc): void {
    if (this.entries.get(boardId)?.doc === doc) this.entries.delete(boardId)
  }

  get(boardId: string): Y.Doc | undefined {
    return this.entries.get(boardId)?.doc
  }

  /** Merges the live state into `target`; no-op without a session. */
  mergeInto(boardId: string, target: Y.Doc): void {
    const live = this.get(boardId)
    if (live) Y.applyUpdate(target, Y.encodeStateAsUpdate(live, Y.encodeStateVector(target)))
  }

  /** Hands a state saved over HTTP to the live session, which relays it to the browsers. */
  publish(boardId: string, state: Uint8Array, origin: unknown = 'http'): void {
    const live = this.get(boardId)
    if (live) Y.applyUpdate(live, state, origin)
  }

  /** Tells the browsers of an open session that something besides the notes changed. */
  notify(boardId: string, notice: Notice): void {
    this.entries.get(boardId)?.notify(notice)
  }
}

export const liveDocs = new LiveDocs()
