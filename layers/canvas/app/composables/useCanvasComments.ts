import type { FieldKey } from '#layers/canvas/shared/fields'
import type { CanvasCommentDto } from '#layers/canvas/shared/schemas'

/** Comments of one board, grouped by field. */
export async function useCanvasComments(boardId: MaybeRefOrGetter<string | null>) {
  const { canAccess } = usePermissions()
  const enabled = computed(() => Boolean(toValue(boardId)) && canAccess('canvas.comment.read'))

  const { data: comments, refresh } = await useFetch<CanvasCommentDto[]>(
    () => `/api/canvas/boards/${toValue(boardId)}/comments`,
    { default: () => [], immediate: enabled.value, watch: false },
  )
  // The board may only exist after "create" – load then.
  watch(enabled, (now) => {
    if (now) refresh()
  })

  function of(field: FieldKey): CanvasCommentDto[] {
    const list = comments.value.filter((comment) => comment.field === field)
    // Open comments first, each group oldest first.
    return [
      ...list.filter((comment) => !comment.resolvedAt),
      ...list.filter((comment) => comment.resolvedAt),
    ]
  }
  function openCount(field: FieldKey): number {
    return comments.value.filter((comment) => comment.field === field && !comment.resolvedAt).length
  }

  return { comments, refresh, of, openCount }
}
