import type { CanvasContent } from '#layers/canvas/shared/content'
import { emptyContent } from '#layers/canvas/shared/content'
import type { CanvasBoardDto, CanvasOperation, CanvasTeamDto } from '#layers/canvas/shared/schemas'

/**
 * The canvas of one team: loads it, creates it, and applies operations.
 * Components only see `content` and `apply()`, so the transport behind it
 * (HTTP now, realtime later) can change without touching them.
 */
export async function useCanvasBoard(teamId: MaybeRefOrGetter<string>) {
  const { can } = usePermissions()
  const { data, error } = await useFetch<CanvasTeamDto>(
    () => `/api/canvas/teams/${toValue(teamId)}`,
  )

  const board = computed<CanvasBoardDto | null>(() => data.value?.board ?? null)
  const content = computed<CanvasContent>(() => board.value?.content ?? emptyContent())
  const editable = computed(() => can('canvas.board.edit', { teamId: toValue(teamId) }))

  function replaceBoard(next: CanvasBoardDto) {
    if (data.value) data.value = { ...data.value, board: next }
  }

  async function create() {
    replaceBoard(
      await $fetch<CanvasBoardDto>(`/api/canvas/teams/${toValue(teamId)}`, { method: 'POST' }),
    )
  }

  /** Sends operations; throws on failure so the caller can show the error. */
  async function apply(operations: CanvasOperation[]) {
    if (!board.value) return
    replaceBoard(
      await $fetch<CanvasBoardDto>(`/api/canvas/boards/${board.value.id}/operations`, {
        method: 'POST',
        body: { operations },
      }),
    )
  }

  return { data, error, board, content, editable, create, apply }
}
