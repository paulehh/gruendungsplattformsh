import * as Y from 'yjs'
import { applyOperations, createDoc, encodeDoc, readContent } from '#layers/canvas/shared/doc'
import type { CanvasContent } from '#layers/canvas/shared/content'
import { emptyContent } from '#layers/canvas/shared/content'
import type { Notice, PresenceEntry } from '#layers/canvas/shared/protocol'
import { fromBase64, livePath } from '#layers/canvas/shared/protocol'
import type { CanvasBoardDto, CanvasOperation, CanvasTeamDto } from '#layers/canvas/shared/schemas'
import type { SyncSocket, SyncStatus } from '#layers/canvas/shared/sync-client'
import { CanvasSyncClient } from '#layers/canvas/shared/sync-client'
import { DomainError } from '#layers/core/shared/errors'

/** Origin of changes made in this browser tab. */
const LOCAL = Symbol('local')

/** Shape `useApiError()` understands, for errors raised locally. */
function asApiError(error: DomainError) {
  return Object.assign(new Error(error.code), { data: { data: { code: error.code } } })
}

export type LiveStatus = SyncStatus | 'idle'

/**
 * The canvas of one team. The browser holds the board as a Yjs document
 * and keeps it in sync over a WebSocket: changes appear for everyone at
 * once, and changes made while the connection is down are sent when it
 * returns. Without a connection (or before it is ready) operations go over
 * HTTP, so the board always works.
 *
 * Components only see `content` and `apply()`.
 */
export async function useCanvasBoard(teamId: MaybeRefOrGetter<string>) {
  const { can } = usePermissions()

  // Lifecycle hooks must be registered before the first `await`.
  let mounted = false
  onMounted(() => {
    mounted = true
    if (board.value && doc && !client) connect(board.value.id)
  })
  onBeforeUnmount(() => {
    mounted = false
    detach()
  })

  const { data, error } = await useFetch<CanvasTeamDto>(
    () => `/api/canvas/teams/${toValue(teamId)}`,
  )

  const board = computed<CanvasBoardDto | null>(() => data.value?.board ?? null)
  const editable = computed(() => can('canvas.board.edit', { teamId: toValue(teamId) }))

  const liveContent = shallowRef<CanvasContent | null>(null)
  const content = computed<CanvasContent>(
    () => liveContent.value ?? board.value?.content ?? emptyContent(),
  )
  const status = ref<LiveStatus>('idle')
  const people = ref<PresenceEntry[]>([])
  const noticeListeners = new Set<(notice: Notice) => void>()

  let doc: Y.Doc | null = null
  let client: CanvasSyncClient | null = null

  function detach() {
    client?.destroy()
    client = null
    doc?.destroy()
    doc = null
    people.value = []
    status.value = 'idle'
  }

  function connect(boardId: string) {
    if (!doc || !mounted) return
    const url = new URL(livePath(boardId), window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    status.value = 'connecting'
    client = new CanvasSyncClient(() => new WebSocket(url) as unknown as SyncSocket, doc, {
      status: (next) => {
        status.value = next
        if (next !== 'online') people.value = []
      },
      presence: (next) => {
        people.value = next
      },
      notice: onNotice,
    })
  }

  /** (Re)builds the live document from a board loaded over HTTP. */
  function attach(dto: CanvasBoardDto) {
    detach()
    const next = createDoc(fromBase64(dto.state))
    next.on('update', () => {
      liveContent.value = readContent(next)
    })
    doc = next
    liveContent.value = readContent(next)
    connect(dto.id)
  }

  function replaceBoard(next: CanvasBoardDto) {
    if (data.value) data.value = { ...data.value, board: next }
  }

  async function reload() {
    if (!board.value) return
    const fresh = await $fetch<CanvasBoardDto>(`/api/canvas/boards/${board.value.id}`)
    replaceBoard(fresh)
    attach(fresh)
  }

  function onNotice(notice: Notice) {
    // The server refused a change: this copy has diverged – start over.
    if (notice.type === 'rejected') void reload().catch(() => {})
    for (const listener of noticeListeners) listener(notice)
  }

  function onNoticeReceived(listener: (notice: Notice) => void) {
    noticeListeners.add(listener)
    if (getCurrentScope()) onScopeDispose(() => noticeListeners.delete(listener))
  }

  if (board.value) attach(board.value)
  // Another team (same page, new route parameter) or a board created just now.
  watch(
    () => board.value?.id,
    (id, previous) => {
      if (id === previous) return
      if (board.value) attach(board.value)
      else detach()
    },
  )

  async function create() {
    const created = await $fetch<CanvasBoardDto>(`/api/canvas/teams/${toValue(teamId)}`, {
      method: 'POST',
    })
    replaceBoard(created)
  }

  /** Applies operations; throws on failure so the caller can show the error. */
  async function apply(operations: CanvasOperation[]) {
    if (!board.value || !doc) return
    if (client?.online) {
      // Check on a copy first: Yjs cannot roll back half an operation list.
      try {
        applyOperations(createDoc(encodeDoc(doc)), operations)
      } catch (failure) {
        throw failure instanceof DomainError ? asApiError(failure) : failure
      }
      applyOperations(doc, operations, LOCAL)
      return
    }
    const result = await $fetch<CanvasBoardDto>(`/api/canvas/boards/${board.value.id}/operations`, {
      method: 'POST',
      body: { operations },
    })
    replaceBoard(result)
    if (doc) Y.applyUpdate(doc, fromBase64(result.state), 'http')
  }

  return {
    data,
    error,
    board,
    content,
    editable,
    status,
    people,
    create,
    apply,
    reload,
    onNoticeReceived,
  }
}
