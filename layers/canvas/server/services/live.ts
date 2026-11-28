import * as Y from 'yjs'

/**
 * Documents with an open realtime session in this process (see rooms.ts).
 * HTTP writes merge the live state before saving and publish their result
 * afterwards, so a browser session and an HTTP call never overwrite each
 * other. With several app instances this needs a shared channel (ADR 0007).
 */
class LiveDocs {
  private readonly docs = new Map<string, Y.Doc>()

  register(boardId: string, doc: Y.Doc): void {
    this.docs.set(boardId, doc)
  }

  unregister(boardId: string, doc: Y.Doc): void {
    if (this.docs.get(boardId) === doc) this.docs.delete(boardId)
  }

  get(boardId: string): Y.Doc | undefined {
    return this.docs.get(boardId)
  }

  /** Merges the live state into `target`; no-op without a session. */
  mergeInto(boardId: string, target: Y.Doc): void {
    const live = this.docs.get(boardId)
    if (live) Y.applyUpdate(target, Y.encodeStateAsUpdate(live, Y.encodeStateVector(target)))
  }

  /** Hands a state saved over HTTP to the live session, which relays it to the browsers. */
  publish(boardId: string, state: Uint8Array, origin: unknown = 'http'): void {
    const live = this.docs.get(boardId)
    if (live) Y.applyUpdate(live, state, origin)
  }
}

export const liveDocs = new LiveDocs()
