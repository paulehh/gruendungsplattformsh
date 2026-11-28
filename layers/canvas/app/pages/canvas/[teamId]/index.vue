<script setup lang="ts">
definePageMeta({ module: 'canvas', access: 'canvas.board.read' })

const { t } = useI18n()
const route = useRoute()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { isAdvisoryTeam } = usePermissions()

const teamId = computed(() => String(route.params.teamId))
const { data, error, board, content, editable, create, apply } = await useCanvasBoard(teamId)
if (error.value || !data.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 404, fatal: true })
}
const teamName = computed(() => data.value?.team.name ?? '')
useHead({ title: () => `${t('canvas.title')} – ${teamName.value}` })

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
    <UiAlert v-if="!editable" variant="info" :title="t('canvas.board.readOnly')" />
    <p class="kern-body kern-body--small ui-muted cv-meta">{{ lastSaved }}</p>
    <div class="cv-board-wrap">
      <CanvasBoard
        :content="content"
        :editable="editable"
        :label="t('canvas.board.label', { team: teamName })"
        :apply="apply"
      />
    </div>
    <CanvasVersionDialog v-if="editable" v-model:open="versionOpen" :board-id="board.id" />
  </template>

  <p class="kern-body kern-body--small ui-muted">{{ t('canvas.attribution') }}</p>
</template>
