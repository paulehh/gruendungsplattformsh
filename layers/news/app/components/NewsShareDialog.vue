<script setup lang="ts">
import type { NewsItemDto } from '#layers/news/shared/schemas'

/**
 * Forward an item to founding teams with a note. Teams that already have it
 * are listed with „Zurücknehmen“; forwarding again updates the note.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ item: NewsItemDto | null }>()
const emit = defineEmits<{ saved: [item: NewsItemDto] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()
const teamsHintId = useId()

const { data: teams } = await useFetch<Array<{ id: string; name: string; status: string }>>(
  '/api/teams',
  { default: () => [] },
)

const selected = ref<Record<string, boolean>>({})
const note = ref('')
const teamsError = ref<string | null>(null)
const formError = ref<string | null>(null)
const saving = ref(false)
const removing = ref<string | null>(null)

const shared = computed(() => new Set(props.item?.shares.map((share) => share.teamId) ?? []))
/** Archived teams get nothing new. */
const available = computed(() =>
  teams.value.filter((team) => team.status !== 'archived' && !shared.value.has(team.id)),
)

watch(open, (isOpen) => {
  if (!isOpen) return
  selected.value = {}
  note.value = ''
  teamsError.value = null
  formError.value = null
})

async function submit() {
  if (!props.item) return
  const teamIds = Object.keys(selected.value).filter((id) => selected.value[id])
  teamsError.value = teamIds.length ? null : t('news.share.teamsRequired')
  if (teamsError.value) return
  saving.value = true
  formError.value = null
  try {
    const saved = await $fetch<NewsItemDto>(`/api/news/items/${props.item.id}/shares`, {
      method: 'POST',
      body: { teamIds, note: note.value },
    })
    toast.success(t('news.share.done', { n: teamIds.length }, teamIds.length))
    open.value = false
    emit('saved', saved)
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

async function remove(shareId: string, teamName: string) {
  if (!props.item) return
  removing.value = shareId
  try {
    await $fetch(`/api/news/shares/${shareId}`, { method: 'DELETE' })
    const saved = await $fetch<NewsItemDto>(`/api/news/items/${props.item.id}`)
    toast.success(t('news.share.removed', { team: teamName }))
    emit('saved', saved)
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    removing.value = null
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="t('news.share.title')" wide>
    <template v-if="item">
      <p class="kern-body">{{ t('news.share.lead', { title: item.title }) }}</p>
      <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />

      <section v-if="item.shares.length" class="ui-stack ui-stack--sm">
        <h3 class="kern-title kern-title--small">{{ t('news.share.current') }}</h3>
        <ul class="ui-plain-list ui-stack ui-stack--sm">
          <li v-for="share in item.shares" :key="share.id" class="ui-row ui-row--between">
            <span>
              {{ share.teamName }}
              <span v-if="share.note" class="kern-body--small ui-muted">– {{ share.note }}</span>
            </span>
            <UiButton
              size="small"
              variant="tertiary"
              icon="remove"
              :loading="removing === share.id"
              :aria-label="`${t('news.shared.remove')}: ${share.teamName}`"
              @click="remove(share.id, share.teamName)"
            >
              {{ t('news.shared.remove') }}
            </UiButton>
          </li>
        </ul>
      </section>

      <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
        <fieldset
          class="kern-fieldset"
          :aria-describedby="teamsError ? `${teamsHintId}-error` : teamsHintId"
        >
          <legend class="kern-label">{{ t('news.share.teams') }}</legend>
          <div :id="teamsHintId" class="kern-hint">{{ t('news.share.teamsHint') }}</div>
          <p v-if="teamsError" :id="`${teamsHintId}-error`" class="kern-error" role="alert">
            <span class="kern-icon kern-icon--danger kern-icon--small" aria-hidden="true" />
            <span class="kern-body">{{ teamsError }}</span>
          </p>
          <div class="kern-fieldset__body">
            <UiCheckbox
              v-for="team in available"
              :key="team.id"
              v-model="selected[team.id]"
              :label="team.name"
            />
            <p v-if="!available.length" class="kern-body ui-muted">
              {{ t('news.share.allTeams') }}
            </p>
          </div>
        </fieldset>
        <UiTextarea
          v-model="note"
          :label="t('news.share.note')"
          :hint="t('news.share.noteHint')"
          :rows="3"
          :maxlength="1000"
        />
      </form>
    </template>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton
        type="submit"
        :form="formId"
        icon="send"
        :loading="saving"
        :disabled="!available.length"
      >
        {{ t('news.share.submit') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
