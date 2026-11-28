import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as syncProtocol from 'y-protocols/sync'
import * as Y from 'yjs'
import { createDoc, encodeDoc, validateDoc } from '../../shared/doc'
import { MAX_NOTES_PER_FIELD } from '../../shared/fields'
import type { Notice, PresenceEntry } from '../../shared/protocol'
import {
  CLOSE_INVALID,
  CLOSE_TOO_LARGE,
  MAX_MESSAGE_BYTES,
  MESSAGE_NOTICE,
  MESSAGE_PRESENCE,
  MESSAGE_SYNC,
  encodeJson,
} from '../../shared/protocol'
import { liveDocs } from './live'

/**
 * Realtime rooms: one Yjs document per open board, shared by every browser
 * that has the board open in this process. Framework-agnostic (the
 * WebSocket handler adapts crossws peers), so it runs in tests with fake
 * peers.
 *
 * - Rights are checked when connecting (WebSocket handler) and again
 *   periodically (`revalidate`); read-only peers receive updates but cannot
 *   send any.
 * - Every update is applied to a copy first and checked with `validateDoc`;
 *   a rejected update is answered with a `rejected` notice and the client
 *   reloads the board.
 * - Changes are saved debounced, and when the last person leaves.
 */

export interface RoomKey {
  boardId: string
  organizationId: string
}

export type RevalidateResult = { canEdit: boolean } | { close: number }

export interface RoomPeer {
  id: string
  userId: string
  name: string
  canEdit: boolean
  send(data: Uint8Array): void
  close(code: number, reason?: string): void
  /** Re-checks session and rights. */
  revalidate?(): Promise<RevalidateResult>
}

export interface RoomStore {
  load(key: RoomKey): Promise<Uint8Array>
  /** Saves `doc` (merged with the stored state) as a change by `editorId`. */
  save(key: RoomKey, doc: Y.Doc, editorId: string | null): Promise<void>
}

export interface RoomOptions {
  saveDelayMs?: number
  maxSaveDelayMs?: number
  revalidateMs?: number
  log?: (level: 'warn' | 'error', event: string, fields: Record<string, unknown>) => void
}

/** Concurrent adds may push a field slightly over the limit (see validateDoc). */
const MERGE_ALLOWANCE = 10
const SAVE_ATTEMPTS = 3

interface Room {
  key: RoomKey
  doc: Y.Doc
  /** Resolves once the stored state is loaded. */
  ready: Promise<void>
  peers: Map<string, RoomPeer>
  /** Peers waiting for `ready`; the room stays open for them. */
  joining: number
  dirtySince: number | null
  lastEditor: string | null
  timer: ReturnType<typeof setTimeout> | null
  saving: Promise<void> | null
  failures: number
}

function syncMessage(write: (encoder: encoding.Encoder) => void): Uint8Array {
  const encoder = encoding.createEncoder()
  encoding.writeVarUint(encoder, MESSAGE_SYNC)
  write(encoder)
  return encoding.toUint8Array(encoder)
}

export class RoomManager {
  private readonly rooms = new Map<string, Room>()
  /** Peers by id, with their room (`null` while it is loading) and early messages. */
  private readonly peers = new Map<
    string,
    { room: Room | null; peer: RoomPeer; queue: Uint8Array[] }
  >()
  private readonly saveDelayMs: number
  private readonly maxSaveDelayMs: number
  private readonly revalidateTimer: ReturnType<typeof setInterval> | null = null

  constructor(
    private readonly store: RoomStore,
    private readonly options: RoomOptions = {},
  ) {
    this.saveDelayMs = options.saveDelayMs ?? 1000
    this.maxSaveDelayMs = options.maxSaveDelayMs ?? 5000
    const revalidateMs = options.revalidateMs ?? 60_000
    if (revalidateMs > 0) {
      this.revalidateTimer = setInterval(() => void this.revalidate(), revalidateMs)
      this.revalidateTimer.unref?.()
    }
  }

  /** Number of open rooms (for tests and diagnostics). */
  get size(): number {
    return this.rooms.size
  }

  async join(key: RoomKey, peer: RoomPeer): Promise<void> {
    const entry = { room: null as Room | null, peer, queue: [] as Uint8Array[] }
    this.peers.set(peer.id, entry)
    const room = this.openRoom(key)
    try {
      await room.ready
    } catch (error) {
      room.joining--
      this.peers.delete(peer.id)
      this.log('error', 'canvas_room_load_failed', { boardId: key.boardId, error })
      peer.close(1011)
      return
    }
    room.joining--
    // Left (or was closed) while the room was loading.
    if (this.peers.get(peer.id) !== entry) {
      this.closeIfEmpty(room)
      return
    }
    entry.room = room
    room.peers.set(peer.id, peer)
    // Ask for what the client has and the server lacks (changes made offline).
    peer.send(syncMessage((encoder) => syncProtocol.writeSyncStep1(encoder, room.doc)))
    this.sendPresence(room)
    for (const message of entry.queue.splice(0)) this.receive(peer.id, message)
  }

  receive(peerId: string, data: Uint8Array): void {
    const entry = this.peers.get(peerId)
    if (!entry) return
    const { room, peer } = entry
    if (data.byteLength > MAX_MESSAGE_BYTES) {
      peer.close(CLOSE_TOO_LARGE)
      return
    }
    if (!room) {
      entry.queue.push(data)
      return
    }
    try {
      const decoder = decoding.createDecoder(data)
      if (decoding.readVarUint(decoder) !== MESSAGE_SYNC) throw new Error('unexpected type')
      const syncType = decoding.readVarUint(decoder)
      if (syncType === syncProtocol.messageYjsSyncStep1) {
        const stateVector = decoding.readVarUint8Array(decoder)
        peer.send(
          syncMessage((encoder) => syncProtocol.writeSyncStep2(encoder, room.doc, stateVector)),
        )
      } else if (
        syncType === syncProtocol.messageYjsSyncStep2 ||
        syncType === syncProtocol.messageYjsUpdate
      ) {
        this.applyUpdate(room, peer, decoding.readVarUint8Array(decoder))
      } else {
        throw new Error('unexpected sync type')
      }
    } catch {
      peer.close(CLOSE_INVALID)
    }
  }

  leave(peerId: string): void {
    const entry = this.peers.get(peerId)
    if (!entry) return
    this.peers.delete(peerId)
    const { room } = entry
    if (!room) return
    room.peers.delete(peerId)
    this.sendPresence(room)
    this.closeIfEmpty(room)
  }

  notify(boardId: string, notice: Notice): void {
    const room = this.rooms.get(boardId)
    if (!room) return
    const message = encodeJson(MESSAGE_NOTICE, notice)
    for (const peer of room.peers.values()) peer.send(message)
  }

  /** Saves every open room (shutdown, tests). */
  async flushAll(): Promise<void> {
    await Promise.all([...this.rooms.values()].map((room) => this.flush(room)))
  }

  async destroy(): Promise<void> {
    if (this.revalidateTimer) clearInterval(this.revalidateTimer)
    await Promise.all(
      [...this.rooms.values()].map((room) =>
        room.ready.then(
          () => this.flush(room),
          () => {},
        ),
      ),
    )
    for (const { peer } of this.peers.values()) peer.close(1001)
    this.peers.clear()
    for (const room of this.rooms.values()) this.dispose(room)
    this.rooms.clear()
  }

  // --- internals -------------------------------------------------------------------

  private openRoom(key: RoomKey): Room {
    let room = this.rooms.get(key.boardId)
    if (!room) {
      const doc = new Y.Doc()
      const created: Room = {
        key,
        doc,
        ready: this.store.load(key).then((state) => {
          if (state.length) Y.applyUpdate(doc, state)
          doc.on('update', (update: Uint8Array, origin: unknown) =>
            this.onUpdate(created, update, origin),
          )
          liveDocs.register(key.boardId, doc, (notice) => this.notify(key.boardId, notice))
        }),
        peers: new Map(),
        joining: 0,
        dirtySince: null,
        lastEditor: null,
        timer: null,
        saving: null,
        failures: 0,
      }
      // A failed load must not block the next attempt.
      created.ready.catch(() => {
        if (this.rooms.get(key.boardId) === created) this.rooms.delete(key.boardId)
        doc.destroy()
      })
      this.rooms.set(key.boardId, created)
      room = created
    }
    room.joining++
    return room
  }

  private onUpdate(room: Room, update: Uint8Array, origin: unknown) {
    const message = syncMessage((encoder) => syncProtocol.writeUpdate(encoder, update))
    for (const peer of room.peers.values()) if (peer !== origin) peer.send(message)
    // Changes over HTTP are saved by their request; only peer changes are pending.
    const editor = [...room.peers.values()].find((peer) => peer === origin)
    if (editor) {
      room.lastEditor = editor.userId
      room.dirtySince ??= Date.now()
      this.scheduleSave(room)
    }
  }

  private applyUpdate(room: Room, peer: RoomPeer, update: Uint8Array) {
    // Apply to a copy first: only valid documents reach the room.
    const probe = createDoc(encodeDoc(room.doc))
    let changed = false
    probe.on('update', () => {
      changed = true
    })
    Y.applyUpdate(probe, update)
    const code = !changed
      ? null
      : peer.canEdit
        ? validateDoc(probe, MAX_NOTES_PER_FIELD + MERGE_ALLOWANCE)
        : 'forbidden'
    probe.destroy()
    if (!changed) return
    if (code) {
      peer.send(encodeJson(MESSAGE_NOTICE, { type: 'rejected', code } satisfies Notice))
      return
    }
    Y.applyUpdate(room.doc, update, peer)
  }

  private sendPresence(room: Room) {
    const people = new Map<string, PresenceEntry>()
    for (const peer of room.peers.values()) {
      const known = people.get(peer.userId)
      people.set(peer.userId, {
        userId: peer.userId,
        name: peer.name,
        canEdit: peer.canEdit || Boolean(known?.canEdit),
      })
    }
    const message = encodeJson(MESSAGE_PRESENCE, [...people.values()])
    for (const peer of room.peers.values()) peer.send(message)
  }

  private scheduleSave(room: Room, delay = this.saveDelayMs) {
    if (room.timer) clearTimeout(room.timer)
    const waited = room.dirtySince === null ? 0 : Date.now() - room.dirtySince
    room.timer = setTimeout(
      () => void this.flush(room),
      Math.max(0, Math.min(delay, this.maxSaveDelayMs - waited)),
    )
    room.timer.unref?.()
  }

  private async flush(room: Room): Promise<void> {
    if (room.timer) clearTimeout(room.timer)
    room.timer = null
    while (room.saving) await room.saving
    if (room.dirtySince !== null) {
      const editor = room.lastEditor
      room.dirtySince = null
      room.saving = this.store
        .save(room.key, room.doc, editor)
        .then(() => {
          room.failures = 0
        })
        .catch((error: unknown) => {
          room.failures++
          this.log('error', 'canvas_room_save_failed', {
            boardId: room.key.boardId,
            attempt: room.failures,
            error,
          })
          if (room.failures < SAVE_ATTEMPTS) {
            room.dirtySince ??= Date.now()
            this.scheduleSave(room, this.maxSaveDelayMs)
          }
        })
        .finally(() => {
          room.saving = null
        })
      await room.saving
    }
    this.closeIfEmpty(room)
  }

  /** Saves and closes a room nobody is in any more. */
  private closeIfEmpty(room: Room) {
    if (room.peers.size > 0 || room.joining > 0 || room.saving) return
    if (room.dirtySince !== null) {
      // Save right away – unless a retry after a failure is already scheduled.
      if (!room.timer || room.failures === 0) void this.flush(room)
      return
    }
    if (room.timer) return
    if (this.rooms.get(room.key.boardId) === room) this.rooms.delete(room.key.boardId)
    this.dispose(room)
  }

  private dispose(room: Room) {
    if (room.timer) clearTimeout(room.timer)
    room.timer = null
    liveDocs.unregister(room.key.boardId, room.doc)
    room.doc.destroy()
  }

  /** Re-checks every connection (runs periodically; public for tests). */
  async revalidate(): Promise<void> {
    await Promise.all(
      [...this.peers.values()].map(async ({ room, peer }) => {
        if (!room || !peer.revalidate) return
        try {
          const result = await peer.revalidate()
          if ('close' in result) {
            peer.close(result.close)
          } else if (result.canEdit !== peer.canEdit) {
            peer.canEdit = result.canEdit
            this.sendPresence(room)
          }
        } catch (error) {
          this.log('warn', 'canvas_room_revalidate_failed', { boardId: room.key.boardId, error })
        }
      }),
    )
  }

  private log(level: 'warn' | 'error', event: string, fields: Record<string, unknown>) {
    const { error, ...rest } = fields
    // Only the error class and code – messages may contain data.
    const details =
      error instanceof Error ? { error: error.name, code: (error as { code?: unknown }).code } : {}
    this.options.log?.(level, event, { ...rest, ...details })
  }
}
