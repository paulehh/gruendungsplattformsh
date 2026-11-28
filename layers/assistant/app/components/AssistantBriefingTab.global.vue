<script setup lang="ts">
import type { ConsentArea, DataClass } from '#layers/assistant/shared/data-policy'
import { CONSENT_AREAS } from '#layers/assistant/shared/data-policy'
import { readSse } from '#layers/assistant/shared/sse'
import type { BriefingInfoDto, TeamBriefingDto } from '#layers/assistant/shared/types'

/**
 * Team detail tab of the advisory team: AI briefing before a consultation
 * (H7). Shows what it may draw on, streams the briefing, keeps nothing –
 * the advisor can save it as an internal note.
 */
const props = defineProps<{ teamId: string }>()

/** Longest note body the CRM accepts. */
const NOTE_MAX = 5000

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { can, isModuleEnabled } = usePermissions()

const { data: info } = await useFetch<BriefingInfoDto>(
  () => `/api/assistant/teams/${props.teamId}/briefing`,
)

const briefing = ref<TeamBriefingDto | null>(null)
/** Text while it is being written; `null` when no briefing is under way. */
const draft = ref<string | null>(null)
const pending = ref(false)
const failure = ref<string | null>(null)
const savingNote = ref(false)
const noteSaved = ref(false)
let controller: AbortController | null = null

const released = computed(() => CONSENT_AREAS.filter((area) => info.value?.consent[area]))
const notReleased = computed(() => CONSENT_AREAS.filter((area) => !info.value?.consent[area]))
const canSaveNote = computed(
  () => isModuleEnabled('crm') && can('crm.note.manage', { teamId: props.teamId }),
)
const providerName = computed(() =>
  info.value ? t(`assistant.provider.name.${info.value.provider.id}`) : '',
)

const areaNames = (areas: readonly ConsentArea[]) =>
  areas.length
    ? areas.map((area) => t(`assistant.consent.area.${area}.name`)).join(', ')
    : t('assistant.briefing.none')
const classNames = (classes: readonly DataClass[]) =>
  classes.map((dataClass) => t(`assistant.dataClass.${dataClass}.name`)).join(', ')

async function create() {
  if (pending.value) return
  pending.value = true
  failure.value = null
  briefing.value = null
  noteSaved.value = false
  draft.value = ''
  controller = new AbortController()
  const received: { result: TeamBriefingDto | null; error: string | null } = {
    result: null,
    error: null,
  }
  try {
    const response = await fetch(`/api/assistant/teams/${props.teamId}/briefing`, {
      method: 'POST',
      headers: { accept: 'text/event-stream' },
      signal: controller.signal,
    })
    if (!response.ok || !response.body) {
      const body = await response.json().catch(() => null)
      failure.value = apiError({ statusCode: response.status, data: body })
      return
    }
    await readSse(response.body, ({ event, data }) => {
      const payload = JSON.parse(data)
      if (event === 'delta') draft.value = (draft.value ?? '') + payload.text
      else if (event === 'done') received.result = payload as TeamBriefingDto
      else if (event === 'error') received.error = payload.code
    })
    if (received.result) {
      briefing.value = received.result
      toast.success(t('assistant.briefing.done'))
    } else {
      failure.value = apiError({ data: { data: { code: received.error ?? 'unknown' } } })
    }
  } catch (error) {
    if (controller?.signal.aborted) {
      briefing.value = {
        text: draft.value ?? '',
        status: 'cancelled',
        usedClasses: [],
        blockedClasses: [],
        withheldAreas: [],
        waivedAreas: [],
        createdAt: new Date().toISOString(),
      }
    } else {
      failure.value = apiError(error)
    }
  } finally {
    draft.value = null
    controller = null
    pending.value = false
  }
}

function cancel() {
  controller?.abort()
}

onBeforeUnmount(cancel)

async function saveNote() {
  if (!briefing.value?.text) return
  savingNote.value = true
  const header = t('assistant.briefing.noteHeader', {
    date: format.dateTime(briefing.value.createdAt),
  })
  let body = `${header}\n\n${briefing.value.text}`
  if (body.length > NOTE_MAX) body = `${body.slice(0, NOTE_MAX - 2)} …`
  try {
    await $fetch(`/api/crm/teams/${props.teamId}/notes`, { method: 'POST', body: { body } })
    noteSaved.value = true
    toast.success(t('assistant.briefing.noteSaved'))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    savingNote.value = false
  }
}
</script>

<template>
  <div v-if="info" class="ui-stack ui-stack--lg">
    <p class="kern-body">{{ t('assistant.briefing.lead') }}</p>
    <UiAlert
      :variant="info.provider.external ? 'warning' : 'info'"
      :title="
        t(`assistant.provider.notice.${info.provider.external ? 'external' : 'internal'}`, {
          provider: providerName,
        })
      "
    >
      <p class="kern-body">{{ t('assistant.briefing.released') }} {{ areaNames(released) }}.</p>
      <p class="kern-body">
        {{ t('assistant.briefing.notReleased') }} {{ areaNames(notReleased) }}.
      </p>
      <p v-if="info.waivesConsent && notReleased.length" class="kern-body">
        {{ t('assistant.briefing.waivesConsent') }}
      </p>
    </UiAlert>

    <div class="ui-row">
      <UiButton icon="auto-awesome" :loading="pending" @click="create">{{
        briefing ? t('assistant.briefing.again') : t('assistant.briefing.create')
      }}</UiButton>
      <UiButton v-if="pending" variant="secondary" icon="close" @click="cancel">{{
        t('assistant.briefing.cancel')
      }}</UiButton>
    </div>

    <UiAlert v-if="failure" variant="danger" :title="failure" live="alert" />

    <!-- Not a live region: the toast announces when the briefing is ready. -->
    <div v-if="draft !== null" class="as-briefing" aria-busy="true" data-testid="briefing-draft">
      <UiMarkdown v-if="draft" :source="draft" />
      <p v-else class="kern-body ui-muted">{{ t('assistant.briefing.writing') }}</p>
    </div>

    <UiEmptyState
      v-else-if="briefing?.status === 'no_data'"
      icon="block"
      :title="t('assistant.briefing.noData.title')"
    >
      <p>{{ t('assistant.briefing.noData.text') }}</p>
    </UiEmptyState>

    <article v-else-if="briefing" class="as-briefing" :aria-label="t('assistant.briefing.result')">
      <p class="kern-label kern-label--small">
        {{
          t('assistant.briefing.createdWith', {
            date: format.dateTime(briefing.createdAt),
            provider: providerName,
          })
        }}
      </p>
      <UiMarkdown v-if="briefing.text" :source="briefing.text" />
      <p v-if="briefing.status === 'cancelled'" class="kern-body ui-muted">
        {{ t('assistant.briefing.cancelled') }}
      </p>
      <p v-else-if="briefing.status === 'refused'" class="kern-body">
        {{ t('assistant.briefing.refused') }}
      </p>
      <p v-if="briefing.waivedAreas.length" class="kern-body kern-body--small ui-muted">
        {{ t('assistant.briefing.waived') }} {{ areaNames(briefing.waivedAreas) }}.
      </p>
      <p v-if="briefing.withheldAreas.length" class="kern-body kern-body--small ui-muted">
        {{ t('assistant.briefing.withheld') }} {{ areaNames(briefing.withheldAreas) }}.
      </p>
      <p v-if="briefing.blockedClasses.length" class="kern-body kern-body--small ui-muted">
        {{ t('assistant.chat.blocked') }} {{ classNames(briefing.blockedClasses) }}.
      </p>
      <p v-if="briefing.text" class="kern-body kern-body--small">
        {{ t('assistant.briefing.check') }}
      </p>
      <div v-if="canSaveNote && briefing.text" class="ui-row">
        <UiButton
          variant="secondary"
          icon="save"
          :loading="savingNote"
          :disabled="noteSaved"
          @click="saveNote"
        >
          {{
            noteSaved ? t('assistant.briefing.noteSavedShort') : t('assistant.briefing.saveNote')
          }}
        </UiButton>
      </div>
    </article>

    <UiEmptyState v-else icon="auto-awesome" :title="t('assistant.briefing.empty.title')">
      <p>{{ t('assistant.briefing.empty.text') }}</p>
    </UiEmptyState>
  </div>
</template>
