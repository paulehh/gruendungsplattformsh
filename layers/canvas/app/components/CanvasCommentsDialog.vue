<script setup lang="ts">
import type { FieldKey } from '#layers/canvas/shared/fields'
import { MAX_COMMENT_LENGTH } from '#layers/canvas/shared/fields'
import type { CanvasCommentDto } from '#layers/canvas/shared/schemas'

/**
 * Comments on one field: the advisory team writes, both sides mark them as
 * done. Every action button is described by the comment's author and date.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  boardId: string
  teamId: string
  field: FieldKey | null
  comments: readonly CanvasCommentDto[]
}>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { can } = usePermissions()
const idPrefix = useId()

const fieldName = computed(() => (props.field ? t(`canvas.fields.${props.field}.title`) : ''))
const canManage = computed(() => can('canvas.comment.manage', { teamId: props.teamId }))
const canResolve = computed(() => can('canvas.comment.resolve', { teamId: props.teamId }))

const body = ref('')
const bodyError = ref<string | null>(null)
const busy = ref(false)

watch(open, (isOpen) => {
  if (isOpen) {
    body.value = ''
    bodyError.value = null
  }
})

async function run(action: () => Promise<unknown>, message: string) {
  busy.value = true
  try {
    await action()
    toast.success(message)
    emit('changed')
    return true
  } catch (error) {
    toast.error(apiError(error))
    return false
  } finally {
    busy.value = false
  }
}

async function submit() {
  bodyError.value = body.value.trim() ? null : t('canvas.comments.required')
  if (bodyError.value || !props.field) return
  const field = props.field
  const saved = await run(
    () =>
      $fetch(`/api/canvas/boards/${props.boardId}/comments`, {
        method: 'POST',
        body: { field, body: body.value },
      }),
    t('canvas.comments.saved'),
  )
  if (saved) body.value = ''
}

function toggle(comment: CanvasCommentDto) {
  const resolved = !comment.resolvedAt
  run(
    () => $fetch(`/api/canvas/comments/${comment.id}`, { method: 'PATCH', body: { resolved } }),
    resolved ? t('canvas.comments.resolvedToast') : t('canvas.comments.reopenedToast'),
  )
}

function remove(comment: CanvasCommentDto) {
  if (!window.confirm(t('canvas.comments.deleteConfirm'))) return
  run(
    () => $fetch(`/api/canvas/comments/${comment.id}`, { method: 'DELETE' }),
    t('canvas.comments.deleted'),
  )
}
</script>

<template>
  <UiDialog
    v-model:open="open"
    :title="t('canvas.comments.dialogTitle', { field: fieldName })"
    wide
  >
    <div class="ui-stack ui-stack--lg">
      <ul
        v-if="comments.length"
        class="ui-plain-list cv-comments"
        :aria-label="t('canvas.comments.listLabel', { field: fieldName })"
      >
        <li
          v-for="comment in comments"
          :key="comment.id"
          class="cv-comment"
          :class="{ 'cv-comment--resolved': comment.resolvedAt }"
        >
          <div class="ui-row ui-row--between">
            <p :id="`${idPrefix}-${comment.id}`" class="kern-body kern-body--small ui-muted">
              {{
                t('canvas.comments.by', {
                  name: comment.authorName ?? t('canvas.comments.unknownAuthor'),
                  date: format.dateTime(comment.createdAt),
                })
              }}
            </p>
            <UiBadge :variant="comment.resolvedAt ? 'success' : 'warning'">
              {{ comment.resolvedAt ? t('canvas.comments.resolved') : t('canvas.comments.open') }}
            </UiBadge>
          </div>
          <p class="kern-body cv-comment__body">{{ comment.body }}</p>
          <p v-if="comment.resolvedAt" class="kern-body kern-body--small ui-muted">
            {{
              comment.resolvedByName
                ? t('canvas.comments.resolvedBy', {
                    date: format.dateTime(comment.resolvedAt),
                    name: comment.resolvedByName,
                  })
                : t('canvas.comments.resolvedAt', { date: format.dateTime(comment.resolvedAt) })
            }}
          </p>
          <div v-if="canResolve || canManage" class="ui-row">
            <UiButton
              v-if="canResolve"
              variant="secondary"
              size="small"
              :icon="comment.resolvedAt ? 'refresh' : 'check'"
              :disabled="busy"
              :aria-describedby="`${idPrefix}-${comment.id}`"
              @click="toggle(comment)"
            >
              {{ comment.resolvedAt ? t('canvas.comments.reopen') : t('canvas.comments.resolve') }}
            </UiButton>
            <UiButton
              v-if="canManage"
              variant="tertiary"
              size="small"
              icon="delete"
              :disabled="busy"
              :aria-describedby="`${idPrefix}-${comment.id}`"
              @click="remove(comment)"
            >
              {{ t('canvas.comments.delete') }}
            </UiButton>
          </div>
        </li>
      </ul>
      <p v-else class="kern-body ui-muted">
        {{ canManage ? t('canvas.comments.emptyAdvisory') : t('canvas.comments.empty') }}
      </p>

      <form v-if="canManage" class="ui-form ui-form--wide" novalidate @submit.prevent="submit">
        <UiTextarea
          v-model="body"
          :label="t('canvas.comments.new')"
          :hint="t('canvas.comments.newHint')"
          :error="bodyError"
          :rows="3"
          :maxlength="MAX_COMMENT_LENGTH"
          required
        />
        <div>
          <UiButton type="submit" icon="send" :loading="busy">
            {{ t('canvas.comments.submit') }}
          </UiButton>
        </div>
      </form>
    </div>
  </UiDialog>
</template>
