import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'

/**
 * Wire protocol of the realtime canvas (binary, lib0 encoding):
 *
 *   varUint type, then
 *   SYNC     → a y-protocols sync message (step 1, step 2 or update)
 *   PRESENCE → JSON list of the people in the room (server → client only)
 *   NOTICE   → JSON event, e.g. "comments changed" (server → client only)
 *
 * Presence is computed by the server from the authenticated sessions –
 * clients cannot claim to be someone else.
 */
export const MESSAGE_SYNC = 0
export const MESSAGE_PRESENCE = 1
export const MESSAGE_NOTICE = 2

export interface PresenceEntry {
  userId: string
  name: string
  canEdit: boolean
}

export type Notice =
  { type: 'comments' } | { type: 'restored' } | { type: 'rejected'; code: string }

/** Close codes. 44xx are final: the client does not reconnect. */
export const CLOSE_INVALID = 4400
export const CLOSE_UNAUTHENTICATED = 4401
export const CLOSE_FORBIDDEN = 4403
export const CLOSE_NOT_FOUND = 4404
export const CLOSE_TOO_LARGE = 1009
export const FINAL_CLOSE_CODES: readonly number[] = [
  CLOSE_UNAUTHENTICATED,
  CLOSE_FORBIDDEN,
  CLOSE_NOT_FOUND,
]

/** Larger messages are refused (the whole board is far smaller). */
export const MAX_MESSAGE_BYTES = 512 * 1024

export function livePath(boardId: string): string {
  return `/api/canvas/boards/${boardId}/live`
}

export function encodeJson(
  type: typeof MESSAGE_PRESENCE | typeof MESSAGE_NOTICE,
  payload: unknown,
) {
  const encoder = encoding.createEncoder()
  encoding.writeVarUint(encoder, type)
  encoding.writeVarString(encoder, JSON.stringify(payload))
  return encoding.toUint8Array(encoder)
}

export function decodeJson<T>(decoder: decoding.Decoder): T {
  return JSON.parse(decoding.readVarString(decoder)) as T
}

// --- base64 for the document state in JSON responses ------------------------------

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

export function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
