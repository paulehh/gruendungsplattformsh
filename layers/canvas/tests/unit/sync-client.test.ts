import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as Y from 'yjs'
import { CLOSE_FORBIDDEN, fromBase64, toBase64 } from '../../shared/protocol'
import type { SyncSocket, SyncStatus } from '../../shared/sync-client'
import { CanvasSyncClient } from '../../shared/sync-client'

class StubSocket implements SyncSocket {
  binaryType = 'blob'
  readyState = 0
  sent: Uint8Array[] = []
  onopen: SyncSocket['onopen'] = null
  onmessage: SyncSocket['onmessage'] = null
  onclose: SyncSocket['onclose'] = null
  onerror: SyncSocket['onerror'] = null
  send(data: Uint8Array) {
    this.sent.push(data)
  }
  close(code = 1000) {
    this.readyState = 3
    this.onclose?.({ code })
  }
  open() {
    this.readyState = 1
    this.onopen?.({})
  }
}

describe('CanvasSyncClient', () => {
  let sockets: StubSocket[]
  let statuses: SyncStatus[]
  let client: CanvasSyncClient

  beforeEach(() => {
    vi.useFakeTimers()
    sockets = []
    statuses = []
    client = new CanvasSyncClient(
      () => {
        const socket = new StubSocket()
        sockets.push(socket)
        return socket
      },
      new Y.Doc(),
      { status: (status) => statuses.push(status) },
    )
  })

  afterEach(() => {
    client.destroy()
    vi.useRealTimers()
  })

  it('starts the handshake when the socket opens', () => {
    sockets[0]!.open()
    expect(sockets[0]!.binaryType).toBe('arraybuffer')
    expect(sockets[0]!.sent).toHaveLength(1)
    expect(client.status).toBe('connecting')
  })

  it('reconnects with growing delays after a lost connection', () => {
    sockets[0]!.open()
    sockets[0]!.close(1006)
    expect(client.status).toBe('connecting')
    vi.advanceTimersByTime(499)
    expect(sockets).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(sockets).toHaveLength(2)
    sockets[1]!.close(1006)
    expect(client.status).toBe('offline')
    vi.advanceTimersByTime(999)
    expect(sockets).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(sockets).toHaveLength(3)
  })

  it('gives up when the server refuses access', () => {
    sockets[0]!.open()
    sockets[0]!.close(CLOSE_FORBIDDEN)
    expect(client.status).toBe('unavailable')
    expect(statuses).toEqual(['unavailable'])
    vi.advanceTimersByTime(60_000)
    expect(sockets).toHaveLength(1)
  })

  it('stops reconnecting once destroyed', () => {
    sockets[0]!.open()
    client.destroy()
    vi.advanceTimersByTime(60_000)
    expect(sockets).toHaveLength(1)
  })
})

describe('base64 of document states', () => {
  it('round-trips binary data of any size', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 7) % 256)
    expect(fromBase64(toBase64(bytes))).toEqual(bytes)
    expect(fromBase64(toBase64(new Uint8Array()))).toEqual(new Uint8Array())
  })
})
