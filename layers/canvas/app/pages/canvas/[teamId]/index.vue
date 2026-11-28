<script setup lang="ts">
import type { FieldKey } from '#layers/canvas/shared/fields'

definePageMeta({ module: 'canvas', access: 'canvas.board.read' })

const { t } = useI18n()
const route = useRoute()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { isAdvisoryTeam, can } = usePermissions()
const { session } = useSession()

const teamId = computed(() => String(route.params.teamId))
const { data, error, board, content, editable, status, people, create, apply, onNoticeReceived } =
  await useCanvasBoard(teamId)
if (error.value || !data.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 404, fatal: true })
}
const teamName = computed(() => data.value?.team.name ?? '')
useHead({ title: () => `${t('canvas.title')} – ${teamName.value}` })

// --- comments ----------------------------------------------------------------------
const comments = await useCanvasComments(() => board.value?.id ?? null)
const canComment = computed(() => can('canvas.comment.manage', { teamId: teamId.value }))
const commentField = ref<FieldKey | null>(null)
const commentsOpen = ref(false)

function commentLabel(field: FieldKey) {
  const count = comments.openCount(field)
  if (count > 0) return t('canvas.comments.buttonOpen', { n: count })
  return canComment.value && comments.of(field).length === 0
    ? t('canvas.comments.add')
    : t('canvas.comments.button')
}
function openComments(field: FieldKey) {
  commentField.value = field
  commentsOpen.value = true
}

// Notices from the realtime session (comments of others, restored versions).
onNoticeReceived((notice) => {
  if (notice.type === 'comments') void comments.refresh()
  else if (notice.type === 'restored') toast.success(t('canvas.live.restored'))
  else if (notice.type === 'rejected') toast.error(t('canvas.live.rejected'))
})

const versionOpen = ref(false)
const creating = ref(false)
async function onCreate() {
  creating.value = true
  try {
    await create()
    toast.success(t('canvas.board.created'))
  } catch (failure) {
    toast.error(apiError(failure))
  } finally {
    creating.value = false
  }
}

const lastSaved = computed(() => {
  if (!board.value || board.value.noteCount === 0) return t('canvas.board.neverSaved')
  const date = format.dateTime(board.value.updatedAt)
  return board.value.updatedByName
    ? t('canvas.board.lastSaved', { date, name: board.value.updatedByName })
    : t('canvas.board.lastSavedUnknown', { date })
})
</script>

<template>
  <UiPageHeader
    :title="t('canvas.title')"
    :lead="teamName"
    :back-to="isAdvisoryTeam ? '/canvas' : undefined"
    :back-label="isAdvisoryTeam ? t('canvas.board.back') : undefined"
  >
    <template v-if="board" #actions>
      <UiButton variant="secondary" icon="history" :to="`/canvas/${teamId}/versionen`">
        {{ t('canvas.versions.open') }}
      </UiButton>
      <UiButton v-if="editable" icon="save" @click="versionOpen = true">
        {{ t('canvas.versions.save') }}
      </UiButton>
    </template>
  </UiPageHeader>

  <UiEmptyState v-if="!board" icon="view-quilt" :title="t('canvas.board.empty.title')">
    <p>{{ editable ? t('canvas.board.empty.team') : t('canvas.board.empty.advisory') }}</p>
    <template v-if="editable" #actions>
      <UiButton icon="add" :loading="creating" @click="onCreate">
        {{ t('canvas.board.empty.create') }}
      </UiButton>
    </template>
  </UiEmptyState>

  <template v-else>
    <UiAlert v-if="!editable" variant="info" :title="t('canvas.board.readOnlyTitle')">
      <p class="kern-body">{{ t('canvas.board.readOnly') }}</p>
    </UiAlert>
    <CanvasLiveStatus
      :status="status"
      :people="people"
      :self-id="session?.user.id ?? null"
      :editable="editable"
      :fallback="lastSaved"
    />
    <div class="cv-board-wrap">
      <CanvasBoard
        :content="content"
        :editable="editable"
        :label="t('canvas.board.label', { team: teamName })"
        :apply="apply"
      >
        <template #field-footer="{ field }">
          <UiButton
            v-if="canComment || comments.of(field).length"
            variant="tertiary"
            size="small"
            icon="forum"
            :aria-label="`${commentLabel(field)} ${t('canvas.comments.context', { field: t(`canvas.fields.${field}.title`) })}`"
            @click="openComments(field)"
          >
            {{ commentLabel(field) }}
          </UiButton>
        </template>
      </CanvasBoard>
    </div>
    <CanvasCommentsDialog
      v-model:open="commentsOpen"
      :board-id="board.id"
      :team-id="teamId"
      :field="commentField"
      :comments="commentField ? comments.of(commentField) : []"
      @changed="comments.refresh()"
    />
    <CanvasVersionDialog v-if="editable" v-model:open="versionOpen" :board-id="board.id" />
  </template>

  <p class="kern-body kern-body--small ui-muted">{{ t('canvas.attribution') }}</p>
</template>
