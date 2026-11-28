import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as syncProtocol from 'y-protocols/sync'
import type * as Y from 'yjs'
import type { Notice, PresenceEntry } from './protocol'
import {
  FINAL_CLOSE_CODES,
  MESSAGE_NOTICE,
  MESSAGE_PRESENCE,
  MESSAGE_SYNC,
  decodeJson,
} from './protocol'

/**
 * Browser side of the realtime canvas: keeps a Yjs document in sync with
 * the server over one WebSocket and reconnects with backoff. The socket is
 * created through a factory so the same code runs in tests without a
 * browser.
 *
 * Status:
 *  - `connecting`: first connection or reconnect in progress
 *  - `online`:     connected and the initial sync is done
 *  - `offline`:    connection lost, retrying
 *  - `unavailable`: the server refused (signed out, no access) – no retries
 */
export type SyncStatus = 'connecting' | 'online' | 'offline' | 'unavailable'

/** The subset of the WebSocket API the client needs. */
export interface SyncSocket {
  binaryType: string
  readonly readyState: number
  send(data: Uint8Array): void
  close(code?: number, reason?: string): void
  onopen: ((event: unknown) => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: ((event: { code: number }) => void) | null
  onerror: ((event: unknown) => void) | null
}

export interface SyncHandlers {
  status?: (status: SyncStatus) => void
  presence?: (people: PresenceEntry[]) => void
  notice?: (notice: Notice) => void
}

const OPEN = 1
const MAX_BACKOFF_MS = 30_000

export class CanvasSyncClient {
  status: SyncStatus = 'connecting'
  private socket: SyncSocket | null = null
  private attempts = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private destroyed = false

  constructor(
    private readonly createSocket: () => SyncSocket,
    private readonly doc: Y.Doc,
    private readonly handlers: SyncHandlers = {},
  ) {
    doc.on('update', this.onDocUpdate)
    this.connect()
  }

  get online(): boolean {
    return this.status === 'online'
  }

  destroy(): void {
    this.destroyed = true
    if (this.timer) clearTimeout(this.timer)
    this.doc.off('update', this.onDocUpdate)
    this.socket?.close(1000)
    this.socket = null
  }

  private setStatus(status: SyncStatus) {
    if (this.status === status) return
    this.status = status
    this.handlers.status?.(status)
  }

  /** Local changes go out immediately; while offline the next handshake carries them. */
  private onDocUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === this || this.socket?.readyState !== OPEN) return
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE_SYNC)
    syncProtocol.writeUpdate(encoder, update)
    this.socket.send(encoding.toUint8Array(encoder))
  }

  private connect() {
    const socket = this.createSocket()
    socket.binaryType = 'arraybuffer'
    this.socket = socket

    socket.onopen = () => {
      // Step 1: "this is what I have" – the server answers with what is missing
      // and asks for what it lacks (local changes made while offline).
      const encoder = encoding.createEncoder()
      encoding.writeVarUint(encoder, MESSAGE_SYNC)
      syncProtocol.writeSyncStep1(encoder, this.doc)
      socket.send(encoding.toUint8Array(encoder))
    }

    socket.onmessage = (event) => {
      const data =
        event.data instanceof Uint8Array ? event.data : new Uint8Array(event.data as ArrayBuffer)
      const decoder = decoding.createDecoder(data)
      const type = decoding.readVarUint(decoder)
      if (type === MESSAGE_SYNC) {
        const encoder = encoding.createEncoder()
        encoding.writeVarUint(encoder, MESSAGE_SYNC)
        const syncType = syncProtocol.readSyncMessage(decoder, encoder, this.doc, this)
        if (encoding.length(encoder) > 1) socket.send(encoding.toUint8Array(encoder))
        if (syncType === syncProtocol.messageYjsSyncStep2) {
          this.attempts = 0
          this.setStatus('online')
        }
      } else if (type === MESSAGE_PRESENCE) {
        this.handlers.presence?.(decodeJson<PresenceEntry[]>(decoder))
      } else if (type === MESSAGE_NOTICE) {
        this.handlers.notice?.(decodeJson<Notice>(decoder))
      }
    }

    socket.onclose = (event) => {
      if (this.socket !== socket) return
      this.socket = null
      if (this.destroyed) return
      if (FINAL_CLOSE_CODES.includes(event.code)) {
        this.setStatus('unavailable')
        return
      }
      this.setStatus(this.status === 'connecting' && this.attempts === 0 ? 'connecting' : 'offline')
      const delay = Math.min(MAX_BACKOFF_MS, 500 * 2 ** this.attempts++)
      this.timer = setTimeout(() => this.connect(), delay)
    }

    socket.onerror = () => {
      // `onclose` follows and handles the reconnect.
    }
  }
}
