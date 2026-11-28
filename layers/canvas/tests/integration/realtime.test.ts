import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { organization, team, user } from '../../../core/server/db/schema'
import { applyOperations, createDoc, notesMap, readContent } from '../../shared/doc'
import type { Notice, PresenceEntry } from '../../shared/protocol'
import { CLOSE_FORBIDDEN, CLOSE_TOO_LARGE, MAX_MESSAGE_BYTES } from '../../shared/protocol'
import type { SyncSocket, SyncStatus } from '../../shared/sync-client'
import { CanvasSyncClient } from '../../shared/sync-client'
import { canvasBoard } from '../../server/db/schema'
import { liveDocs } from '../../server/services/live'
import { createRoomStore } from '../../server/services/room-store'
import type { RevalidateResult, RoomKey } from '../../server/services/rooms'
import { RoomManager } from '../../server/services/rooms'

/**
 * Realtime rooms against a real PostgreSQL: browsers (sync clients over an
 * in-memory socket) edit together, read-only peers cannot write, invalid
 * updates are refused, and the room saves to the database.
 */
const app = connectAsApp()
const owner = connectAsOwner()

let key: RoomKey
let founderId: string
let tarekId: string
let advisorId: string
let manager: RoomManager

const tick = () => new Promise((resolve) => setTimeout(resolve, 5))
async function until(condition: () => boolean, timeoutMs = 2000) {
  const start = Date.now()
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out')
    await tick()
  }
}

interface Browser {
  doc: Y.Doc
  client: CanvasSyncClient
  status: SyncStatus[]
  presence: PresenceEntry[][]
  notices: Notice[]
  socket: () => FakeSocket | null
}

/** One end of an in-memory WebSocket; the other end is a room peer. */
class FakeSocket implements SyncSocket {
  binaryType = 'blob'
  readyState = 0
  onopen: SyncSocket['onopen'] = null
  onmessage: SyncSocket['onmessage'] = null
  onclose: SyncSocket['onclose'] = null
  onerror: SyncSocket['onerror'] = null
  readonly id = randomUUID()

  constructor(
    rooms: RoomManager,
    person: { userId: string; name: string; canEdit: boolean },
    revalidate?: () => Promise<RevalidateResult>,
  ) {
    this.rooms = rooms
    queueMicrotask(() => {
      this.readyState = 1
      void rooms.join(key, {
        id: this.id,
        ...person,
        send: (data) => {
          const copy = data.slice()
          queueMicrotask(() => {
            if (this.readyState === 1) this.onmessage?.({ data: copy.buffer })
          })
        },
        close: (code) => this.close(code),
        revalidate,
      })
      this.onopen?.({})
    })
  }

  private readonly rooms: RoomManager

  send(data: Uint8Array): void {
    const copy = data.slice()
    queueMicrotask(() => this.rooms.receive(this.id, copy))
  }

  close(code = 1000): void {
    if (this.readyState === 3) return
    this.readyState = 3
    this.rooms.leave(this.id)
    queueMicrotask(() => this.onclose?.({ code }))
  }
}

const browsers: Browser[] = []

async function openBrowser(
  person: { userId: string; name: string; canEdit: boolean },
  options: { doc?: Y.Doc; revalidate?: () => Promise<RevalidateResult> } = {},
): Promise<Browser> {
  const [row] = await owner.db
    .select({ state: canvasBoard.state })
    .from(canvasBoard)
    .where(eq(canvasBoard.id, key.boardId))
  const doc = options.doc ?? createDoc(row!.state)
  let current: FakeSocket | null = null
  const browser: Browser = {
    doc,
    status: [],
    presence: [],
    notices: [],
    socket: () => current,
    client: null as unknown as CanvasSyncClient,
  }
  browser.client = new CanvasSyncClient(
    () => {
      current = new FakeSocket(manager, person, options.revalidate)
      return current
    },
    doc,
    {
      status: (status) => browser.status.push(status),
      presence: (people) => browser.presence.push(people),
      notice: (notice) => browser.notices.push(notice),
    },
  )
  browsers.push(browser)
  await until(() => browser.client.online)
  return browser
}

async function storedContent() {
  const [row] = await owner.db
    .select({
      content: canvasBoard.content,
      revision: canvasBoard.revision,
      updatedBy: canvasBoard.updatedBy,
    })
    .from(canvasBoard)
    .where(eq(canvasBoard.id, key.boardId))
  return row!
}

function noteIds(doc: Y.Doc) {
  return Object.values(readContent(doc)).flatMap((notes) => notes.map((note) => note.id))
}

beforeAll(async () => {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, 'nordstadt'))
  const [solar] = await owner.db.select().from(team).where(eq(team.name, 'SolarSense'))
  const [board] = await owner.db
    .select({ id: canvasBoard.id })
    .from(canvasBoard)
    .where(eq(canvasBoard.teamId, solar!.id))
  key = { boardId: board!.id, organizationId: org!.id }
  const people = await owner.db.select({ id: user.id, email: user.email }).from(user)
  const idOf = (email: string) => people.find((person) => person.email === email)!.id
  founderId = idOf('team@nordstadt.example')
  tarekId = idOf('tarek@nordstadt.example')
  advisorId = idOf('beratung@nordstadt.example')
})

afterEach(async () => {
  for (const browser of browsers.splice(0)) browser.client.destroy()
  await manager?.destroy()
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

function newManager() {
  manager = new RoomManager(
    createRoomStore(() => app.db),
    {
      saveDelayMs: 20,
      maxSaveDelayMs: 100,
      revalidateMs: 0,
    },
  )
  return manager
}

describe('realtime rooms', () => {
  it('syncs two editors, shows who is there and saves as the last editor', async () => {
    newManager()
    const before = await storedContent()
    const lena = await openBrowser({ userId: founderId, name: 'Lena', canEdit: true })
    const tarek = await openBrowser({ userId: tarekId, name: 'Tarek', canEdit: true })
    expect(manager.size).toBe(1)
    await until(() => lena.presence.at(-1)?.length === 2)
    expect(
      lena.presence
        .at(-1)!
        .map((person) => person.name)
        .sort(),
    ).toEqual(['Lena', 'Tarek'])

    const id = randomUUID()
    applyOperations(tarek.doc, [{ type: 'add', id, field: 'channels', text: 'Messe' }], 'local')
    await until(() => noteIds(lena.doc).includes(id))

    await manager.flushAll()
    const after = await storedContent()
    expect(after.revision).toBe(before.revision + 1)
    expect(after.updatedBy).toBe(tarekId)
    expect(JSON.stringify(after.content)).toContain(id)

    // Clean up through the room as well.
    applyOperations(lena.doc, [{ type: 'remove', id }], 'local')
    await until(() => !noteIds(tarek.doc).includes(id))
    await manager.flushAll()
    expect(JSON.stringify((await storedContent()).content)).not.toContain(id)
  })

  it('lets read-only peers watch but refuses their updates', async () => {
    newManager()
    const lena = await openBrowser({ userId: founderId, name: 'Lena', canEdit: true })
    const advisor = await openBrowser({ userId: advisorId, name: 'Beratung', canEdit: false })
    await until(() => lena.presence.at(-1)?.length === 2)
    expect(lena.presence.at(-1)!.find((p) => p.userId === advisorId)?.canEdit).toBe(false)

    const watched = randomUUID()
    applyOperations(lena.doc, [{ type: 'add', id: watched, field: 'channels', text: 'A' }], 'x')
    await until(() => noteIds(advisor.doc).includes(watched))

    const forged = randomUUID()
    applyOperations(advisor.doc, [{ type: 'add', id: forged, field: 'channels', text: 'B' }], 'x')
    await until(() => advisor.notices.length > 0)
    expect(advisor.notices[0]).toEqual({ type: 'rejected', code: 'forbidden' })
    await tick()
    expect(noteIds(lena.doc)).not.toContain(forged)
    expect(noteIds(lena.doc)).toContain(watched)

    applyOperations(lena.doc, [{ type: 'remove', id: watched }], 'x')
    await manager.flushAll()
    const stored = JSON.stringify((await storedContent()).content)
    expect(stored).not.toContain(forged)
    expect(stored).not.toContain(watched)
  })

  it('refuses documents that break the rules and keeps everybody else unchanged', async () => {
    newManager()
    const lena = await openBrowser({ userId: founderId, name: 'Lena', canEdit: true })
    const tarek = await openBrowser({ userId: tarekId, name: 'Tarek', canEdit: true })
    const before = noteIds(lena.doc)

    // A faulty client writes a note that is far too long.
    const note = new Y.Map<string>()
    tarek.doc.transact(() => {
      note.set('field', 'channels')
      note.set('position', 'a0')
      note.set('text', 'x'.repeat(5000))
      notesMap(tarek.doc).set(randomUUID(), note)
    })
    await until(() => tarek.notices.length > 0)
    expect(tarek.notices[0]).toEqual({ type: 'rejected', code: 'canvas_invalid_document' })

    // The refused change stays in Tarek's copy, so later changes depend on it and can
    // never be applied – that is why the browser reloads the board after a rejection.
    tarek.client.destroy()
    const reloaded = await openBrowser({ userId: tarekId, name: 'Tarek', canEdit: true })

    // An extra top-level type is refused as well.
    reloaded.doc.getText('other').insert(0, 'nope')
    await until(() => reloaded.notices.length > 0)
    expect(reloaded.notices[0]).toEqual({ type: 'rejected', code: 'canvas_invalid_document' })

    await tick()
    expect(noteIds(lena.doc)).toEqual(before)
    expect(lena.doc.share.has('other')).toBe(false)
  })

  it('accepts concurrent adds that push a field slightly over the limit', async () => {
    newManager()
    const lena = await openBrowser({ userId: founderId, name: 'Lena', canEdit: true })
    const tarek = await openBrowser({ userId: tarekId, name: 'Tarek', canEdit: true })
    // Both add the same "last" note offline; the merged field has one more than allowed.
    const ids = [randomUUID(), randomUUID()]
    lena.socket()!.close(1006)
    tarek.socket()!.close(1006)
    applyOperations(lena.doc, [{ type: 'add', id: ids[0]!, field: 'key_partners', text: 'A' }])
    applyOperations(tarek.doc, [{ type: 'add', id: ids[1]!, field: 'key_partners', text: 'B' }])
    lena.client.destroy()
    tarek.client.destroy()
    const lenaAgain = await openBrowser(
      { userId: founderId, name: 'Lena', canEdit: true },
      { doc: lena.doc },
    )
    await openBrowser({ userId: tarekId, name: 'Tarek', canEdit: true }, { doc: tarek.doc })
    await until(() => ids.every((id) => noteIds(lenaAgain.doc).includes(id)))
    expect(lenaAgain.notices).toEqual([])
    applyOperations(
      lenaAgain.doc,
      ids.map((id) => ({ type: 'remove' as const, id })),
    )
    await manager.flushAll()
    const stored = JSON.stringify((await storedContent()).content)
    for (const id of ids) expect(stored).not.toContain(id)
  })

  it('sends changes made offline when the connection returns', async () => {
    newManager()
    const lena = await openBrowser({ userId: founderId, name: 'Lena', canEdit: true })
    const tarek = await openBrowser({ userId: tarekId, name: 'Tarek', canEdit: true })
    lena.client.destroy()
    const offline = randomUUID()
    applyOperations(lena.doc, [{ type: 'add', id: offline, field: 'channels', text: 'Zug' }])
    expect(noteIds(tarek.doc)).not.toContain(offline)

    await openBrowser({ userId: founderId, name: 'Lena', canEdit: true }, { doc: lena.doc })
    await until(() => noteIds(tarek.doc).includes(offline))
    applyOperations(tarek.doc, [{ type: 'remove', id: offline }], 'x')
    await manager.flushAll()
  })

  it('relays HTTP saves and notices, and closes the room after the last person leaves', async () => {
    newManager()
    const lena = await openBrowser({ userId: founderId, name: 'Lena', canEdit: true })
    expect(liveDocs.get(key.boardId)).toBeDefined()

    // A change saved over HTTP (see operations.post.ts) arrives in the browser.
    const viaHttp = randomUUID()
    const other = createDoc(Y.encodeStateAsUpdate(liveDocs.get(key.boardId)!))
    applyOperations(other, [{ type: 'add', id: viaHttp, field: 'channels', text: 'HTTP' }])
    liveDocs.publish(key.boardId, Y.encodeStateAsUpdate(other))
    await until(() => noteIds(lena.doc).includes(viaHttp))

    liveDocs.notify(key.boardId, { type: 'comments' })
    await until(() => lena.notices.length > 0)
    expect(lena.notices[0]).toEqual({ type: 'comments' })

    applyOperations(lena.doc, [{ type: 'remove', id: viaHttp }], 'x')
    await tick()
    lena.client.destroy()
    await until(() => manager.size === 0)
    expect(liveDocs.get(key.boardId)).toBeUndefined()
    expect(JSON.stringify((await storedContent()).content)).not.toContain(viaHttp)
  })

  it('closes connections whose rights are gone and updates changed rights', async () => {
    newManager()
    let result: RevalidateResult = { canEdit: true }
    const lena = await openBrowser(
      { userId: founderId, name: 'Lena', canEdit: true },
      { revalidate: async () => result },
    )
    const tarek = await openBrowser({ userId: tarekId, name: 'Tarek', canEdit: true })

    result = { canEdit: false }
    await manager.revalidate()
    await until(() => tarek.presence.at(-1)?.find((p) => p.userId === founderId)?.canEdit === false)
    const forged = randomUUID()
    applyOperations(lena.doc, [{ type: 'add', id: forged, field: 'channels', text: 'X' }], 'x')
    await until(() => lena.notices.length > 0)
    expect(noteIds(tarek.doc)).not.toContain(forged)

    result = { close: CLOSE_FORBIDDEN }
    await manager.revalidate()
    await until(() => lena.client.status === 'unavailable')
    await until(() => tarek.presence.at(-1)?.length === 1)
  })

  it('closes connections that send oversized or malformed messages', async () => {
    newManager()
    const lena = await openBrowser({ userId: founderId, name: 'Lena', canEdit: true })
    const closed: number[] = []
    const socket = lena.socket()!
    const original = socket.onclose
    socket.onclose = (event) => {
      closed.push(event.code)
      original?.(event)
    }
    manager.receive(socket.id, new Uint8Array(MAX_MESSAGE_BYTES + 1))
    await until(() => closed.length > 0)
    expect(closed[0]).toBe(CLOSE_TOO_LARGE)
    // The client reconnects by itself.
    await until(() => lena.client.online && lena.socket() !== socket, 3000)
  })
})
