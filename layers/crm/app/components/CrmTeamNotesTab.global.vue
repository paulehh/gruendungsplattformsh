<script setup lang="ts">
import type { NoteDto } from '#layers/crm/shared/schemas'

/** Team detail tab: internal notes of the advisory team. */
const props = defineProps<{ teamId: string }>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { can } = usePermissions()

const { data: notes, refresh } = await useFetch<NoteDto[]>(
  () => `/api/crm/teams/${props.teamId}/notes`,
  {
    default: () => [],
  },
)
const canManage = computed(() => can('crm.note.manage', { teamId: props.teamId }))

const body = ref('')
const bodyError = ref<string | null>(null)
const saving = ref(false)

async function add() {
  bodyError.value = body.value.trim() ? null : t('crm.team.notes.required')
  if (bodyError.value) return
  saving.value = true
  try {
    await $fetch(`/api/crm/teams/${props.teamId}/notes`, {
      method: 'POST',
      body: { body: body.value },
    })
    body.value = ''
    toast.success(t('ui.saved'))
    await refresh()
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    saving.value = false
  }
}

async function remove(note: NoteDto) {
  if (!window.confirm(t('crm.team.notes.deleteConfirm'))) return
  try {
    await $fetch(`/api/crm/notes/${note.id}`, { method: 'DELETE' })
    toast.success(t('ui.deleted'))
  } catch (error) {
    toast.error(apiError(error))
  }
  await refresh()
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <UiAlert variant="info" :title="t('crm.team.notes.hintTitle')">
      <p class="kern-body">{{ t('crm.team.notes.hint') }}</p>
    </UiAlert>

    <form v-if="canManage" class="ui-form ui-form--wide" novalidate @submit.prevent="add">
      <UiTextarea
        v-model="body"
        :label="t('crm.team.notes.new')"
        :error="bodyError"
        :rows="3"
        :maxlength="5000"
        required
      />
      <div>
        <UiButton type="submit" icon="save" :loading="saving">{{
          t('crm.team.notes.add')
        }}</UiButton>
      </div>
    </form>

    <ul
      v-if="notes.length"
      class="ui-plain-list crm-notes"
      :aria-label="t('crm.team.notes.listLabel')"
    >
      <li v-for="note in notes" :key="note.id" class="crm-note">
        <div class="ui-row ui-row--between">
          <p class="kern-body kern-body--small ui-muted">
            {{
              t('crm.team.notes.by', {
                name: note.authorName ?? t('crm.team.notes.unknownAuthor'),
                date: format.dateTime(note.createdAt),
              })
            }}
          </p>
          <UiButton
            v-if="canManage"
            variant="tertiary"
            size="small"
            icon="delete"
            icon-only
            @click="remove(note)"
          >
            {{ t('crm.team.notes.delete', { date: format.dateTime(note.createdAt) }) }}
          </UiButton>
        </div>
        <p class="kern-body crm-prewrap">{{ note.body }}</p>
        <CoreLinks
          :links="note.links"
          :endpoint="`/api/crm/notes/${note.id}/links`"
          :context="t('crm.team.notes.linkContext', { date: format.dateTime(note.createdAt) })"
          :can-add="canManage"
          @changed="refresh"
        />
      </li>
    </ul>
    <UiEmptyState v-else icon="description" :title="t('crm.team.notes.empty.title')" :level="3">
      <p>{{ t('crm.team.notes.empty.text') }}</p>
    </UiEmptyState>
  </div>
</template>
