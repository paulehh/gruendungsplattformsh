<script setup lang="ts">
import type { ConsentArea, ShareAudience } from '#layers/assistant/shared/data-policy'
import { CONSENT_AREAS, DATA_CLASSES } from '#layers/assistant/shared/data-policy'
import { readSse } from '#layers/assistant/shared/sse'
import type {
  AssistantStatusDto,
  ChatMessageDto,
  ConversationDetailDto,
  ConversationDto,
  SharedConversationDto,
} from '#layers/assistant/shared/types'

definePageMeta({ module: 'assistant', access: 'assistant.chat.use' })

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { isAdvisoryTeam } = usePermissions()
useHead({ title: () => t('assistant.chat.title') })

const { data: status, refresh: refreshStatus } =
  await useFetch<AssistantStatusDto>('/api/assistant/status')
const { data: conversations, refresh: refreshConversations } = await useFetch<ConversationDto[]>(
  '/api/assistant/conversations',
  { default: () => [] },
)
const { data: sharedConversations } = await useFetch<SharedConversationDto[]>(
  '/api/assistant/conversations/shared',
  { default: () => [] },
)
const { data: teams } = await useFetch<Array<{ id: string; name: string }>>('/api/teams', {
  default: () => [],
  immediate: isAdvisoryTeam.value,
})

const conversationId = ref<string | null>(null)
const messages = ref<ChatMessageDto[]>([])
/** Set when the open conversation is someone else's, shared with the viewer (read only). */
const owner = ref<{ name: string } | null>(null)
const sharedWith = ref<ShareAudience[]>([])
const shareable = ref<ShareAudience[]>([])
const conversationTeamName = ref<string | null>(null)
const shareOpen = ref(false)
const readOnly = computed(() => owner.value !== null)
const input = ref('')
const teamId = ref('')
const pending = ref(false)
const failure = ref<string | null>(null)
const log = ref<HTMLElement | null>(null)
/** Answer while it is being written; `null` when no answer is under way. */
const draft = ref<string | null>(null)
/**
 * What the assistant is doing right now: looking for sources (until the
 * server confirms the question), waiting for the first words of the model,
 * writing. `null` when no answer is under way.
 */
const phase = computed<'searching' | 'thinking' | 'writing' | null>(() => {
  if (!pending.value) return null
  if (draft.value === null) return 'searching'
  return draft.value ? 'writing' : 'thinking'
})
let controller: AbortController | null = null

// "internal" only when neither the answer nor the search leaves the organization.
const noticeKind = computed(() =>
  status.value?.provider.external
    ? 'external'
    : status.value?.embedding?.external
      ? 'externalSearch'
      : 'internal',
)
const usedClasses = computed(() =>
  DATA_CLASSES.filter((dataClass) => status.value?.matrix[dataClass]),
)
const examples = computed(() => [
  t('assistant.chat.examples.one'),
  t('assistant.chat.examples.two'),
  t('assistant.chat.examples.three'),
])

function startNew() {
  conversationId.value = null
  messages.value = []
  owner.value = null
  sharedWith.value = []
  shareable.value = []
  conversationTeamName.value = null
  failure.value = null
}

async function load(id: string): Promise<ConversationDetailDto> {
  return await $fetch<ConversationDetailDto>(`/api/assistant/conversations/${id}`)
}

async function open(id: string) {
  try {
    const loaded = await load(id)
    conversationId.value = id
    messages.value = loaded.messages
    teamId.value = loaded.conversation.teamId ?? ''
    owner.value = loaded.owner
    sharedWith.value = loaded.conversation.sharedWith
    shareable.value = loaded.shareable
    conversationTeamName.value = loaded.conversation.teamName
    failure.value = null
  } catch (error) {
    toast.error(apiError(error))
  }
}

/** Opens the share dialog with what can be shared after the latest answer. */
async function openShare() {
  if (!conversationId.value) return
  try {
    const loaded = await load(conversationId.value)
    sharedWith.value = loaded.conversation.sharedWith
    shareable.value = loaded.shareable
    conversationTeamName.value = loaded.conversation.teamName
    shareOpen.value = true
  } catch (error) {
    toast.error(apiError(error))
  }
}

async function onShared(audiences: ShareAudience[]) {
  sharedWith.value = audiences
  await refreshConversations()
}

const audienceNames = (audiences: readonly ShareAudience[], teamName: string | null) =>
  audiences
    .map((audience) =>
      audience === 'team'
        ? t('assistant.share.status.team', { team: teamName ?? '' })
        : t('assistant.share.status.advisory'),
    )
    .join(', ')

const author = (message: ChatMessageDto) =>
  message.role === 'user' && owner.value
    ? owner.value.name
    : t(`assistant.chat.author.${message.role}`)

/** Same shape as an API error from `$fetch`, so `useApiError` can translate it. */
const codeError = (code: string, statusCode?: number) => ({ statusCode, data: { data: { code } } })

async function scrollToEnd() {
  await nextTick()
  log.value?.lastElementChild?.scrollIntoView({ block: 'nearest' })
}

/**
 * Sends the question and shows the answer while the model writes it
 * (server-sent events). The partial text stays outside the live region; the
 * finished answer is added to the log and announced once.
 */
async function send() {
  const message = input.value.trim()
  if (!message || pending.value) return
  pending.value = true
  failure.value = null
  controller = new AbortController()
  let started = false
  let answer: ChatMessageDto | null = null
  let errorCode: string | null = null
  try {
    const response = await fetch('/api/assistant/chat/stream', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify({
        conversationId: conversationId.value,
        teamId: teamId.value || null,
        message,
      }),
      signal: controller.signal,
    })
    if (!response.ok || !response.body) {
      const body = await response.json().catch(() => null)
      failure.value = apiError({ statusCode: response.status, data: body })
      return
    }
    await readSse(response.body, ({ event, data }) => {
      const payload = JSON.parse(data)
      if (event === 'start') {
        started = true
        conversationId.value = payload.conversationId
        messages.value = [...messages.value, payload.user as ChatMessageDto]
        input.value = ''
        draft.value = ''
      } else if (event === 'delta') {
        draft.value = (draft.value ?? '') + payload.text
      } else if (event === 'done') {
        answer = payload as ChatMessageDto
      } else if (event === 'error') {
        errorCode = payload.code
      }
    })
    if (answer) messages.value = [...messages.value, answer]
    else failure.value = apiError(codeError(errorCode ?? 'unknown'))
  } catch (error) {
    if (controller?.signal.aborted) {
      // The server stores the partial answer as cancelled; show the same here.
      if (started) {
        messages.value = [
          ...messages.value,
          {
            id: `cancelled-${Date.now()}`,
            role: 'assistant',
            content: draft.value ?? '',
            sources: [],
            escalation: null,
            blockedClasses: [],
            status: 'cancelled',
            limitedByShare: false,
            createdAt: new Date().toISOString(),
          },
        ]
      }
    } else {
      failure.value = apiError(error)
    }
  } finally {
    draft.value = null
    controller = null
    pending.value = false
    if (started) {
      await refreshConversations()
      await scrollToEnd()
    }
  }
}

function cancel() {
  controller?.abort()
}

onBeforeUnmount(cancel)

async function setConsent(
  team: AssistantStatusDto['teams'][number],
  area: ConsentArea,
  allowed: boolean,
) {
  try {
    await $fetch(`/api/assistant/consent/${team.id}`, {
      method: 'PUT',
      body: { areas: { [area]: allowed } },
    })
    toast.success(t('ui.saved'))
  } catch (error) {
    toast.error(apiError(error))
  }
  await refreshStatus()
}
</script>

<template>
  <UiPageHeader :title="t('assistant.chat.title')" :lead="t('assistant.chat.lead')" />

  <UiAlert
    v-if="status"
    :variant="noticeKind === 'internal' ? 'info' : 'warning'"
    :title="
      t(`assistant.provider.notice.${noticeKind}`, {
        provider: t(`assistant.provider.name.${status.provider.id}`),
      })
    "
  >
    <p class="kern-body">
      {{ t('assistant.chat.usedClasses') }}
      {{ usedClasses.map((dataClass) => t(`assistant.dataClass.${dataClass}.name`)).join(', ') }}.
      {{ status.provider.external ? t('assistant.chat.externalHint') : '' }}
    </p>
    <p v-if="status.pseudonymize" class="kern-body">
      {{ t('assistant.chat.pseudonymized') }}
    </p>
    <p v-if="status.embedding?.external" class="kern-body">
      {{
        t('assistant.chat.embeddingExternal', {
          provider: t(`assistant.provider.name.${status.embedding.id}`),
        })
      }}
    </p>
  </UiAlert>

  <div class="as-layout">
    <aside class="as-side" :aria-label="t('assistant.chat.conversations')">
      <UiButton variant="secondary" icon="add" block @click="startNew">{{
        t('assistant.chat.new')
      }}</UiButton>
      <h2 class="kern-label">{{ t('assistant.chat.conversations') }}</h2>
      <p v-if="conversations.length === 0" class="kern-body kern-body--small ui-muted">
        {{ t('assistant.chat.noConversations') }}
      </p>
      <ul v-else class="ui-plain-list as-side__list">
        <li v-for="conversation in conversations" :key="conversation.id">
          <button
            type="button"
            class="as-side__item"
            :aria-current="conversation.id === conversationId ? 'true' : undefined"
            @click="open(conversation.id)"
          >
            <span>{{ conversation.title }}</span>
            <span class="kern-body kern-body--small ui-muted">
              {{ format.date(conversation.updatedAt) }}
              <template v-if="conversation.sharedWith.length">
                · <UiIcon name="group" size="sm" /> {{ t('assistant.share.shared') }}
              </template>
            </span>
          </button>
        </li>
      </ul>

      <h2 class="kern-label">{{ t('assistant.share.sharedWithMe') }}</h2>
      <p v-if="sharedConversations.length === 0" class="kern-body kern-body--small ui-muted">
        {{ t('assistant.share.noneSharedWithMe') }}
      </p>
      <ul v-else class="ui-plain-list as-side__list">
        <li v-for="conversation in sharedConversations" :key="conversation.id">
          <button
            type="button"
            class="as-side__item"
            :aria-current="conversation.id === conversationId ? 'true' : undefined"
            @click="open(conversation.id)"
          >
            <span>{{ conversation.title }}</span>
            <span class="kern-body kern-body--small ui-muted">
              {{
                conversation.teamName
                  ? t('assistant.share.fromWithTeam', {
                      name: conversation.ownerName,
                      team: conversation.teamName,
                    })
                  : t('assistant.share.from', { name: conversation.ownerName })
              }}
              · {{ format.date(conversation.updatedAt) }}
            </span>
          </button>
        </li>
      </ul>
    </aside>

    <section class="as-main" :aria-label="t('assistant.chat.current')">
      <UiAlert
        v-if="owner"
        variant="info"
        :title="t('assistant.share.readOnly.title', { name: owner.name })"
      >
        <p class="kern-body">{{ t('assistant.share.readOnly.text', { name: owner.name }) }}</p>
      </UiAlert>

      <div v-else-if="conversationId && messages.length" class="as-share">
        <p class="kern-body kern-body--small">
          <UiIcon :name="sharedWith.length ? 'group' : 'lock'" size="sm" />
          {{
            sharedWith.length
              ? t('assistant.share.status.sharedWith', {
                  audiences: audienceNames(sharedWith, conversationTeamName),
                })
              : t('assistant.share.status.private')
          }}
        </p>
        <UiButton variant="secondary" size="small" icon="share" @click="openShare">{{
          t('assistant.share.button')
        }}</UiButton>
        <p v-if="sharedWith.length" class="kern-body kern-body--small ui-muted as-share__hint">
          {{ t('assistant.share.status.limited') }}
        </p>
      </div>

      <UiSelect
        v-if="isAdvisoryTeam && !conversationId"
        v-model="teamId"
        :label="t('assistant.chat.team')"
        :hint="t('assistant.chat.teamHint')"
        :options="teams.map((team) => ({ value: team.id, label: team.name }))"
        :placeholder="t('assistant.chat.noTeam')"
      />

      <UiEmptyState
        v-if="messages.length === 0"
        icon="auto-awesome"
        :title="t('assistant.chat.empty.title')"
      >
        <p>{{ t('assistant.chat.empty.text') }}</p>
        <template #actions>
          <UiButton
            v-for="example in examples"
            :key="example"
            variant="secondary"
            size="small"
            @click="input = example"
          >
            {{ example }}
          </UiButton>
        </template>
      </UiEmptyState>

      <!-- The live region wraps the list: role="log" on the <ol> itself would strip its list semantics. -->
      <div v-else role="log" aria-live="polite" :aria-label="t('assistant.chat.log')">
        <ol ref="log" class="ui-plain-list as-log">
          <li
            v-for="message in messages"
            :key="message.id"
            class="as-message"
            :class="`as-message--${message.role}`"
          >
            <p class="kern-label as-message__author">
              <UiIcon
                :name="message.role === 'user' ? 'account-circle' : 'auto-awesome'"
                size="sm"
              />
              {{ author(message) }}
            </p>
            <p v-if="message.role === 'user'" class="kern-body as-message__text">
              {{ message.content }}
            </p>
            <UiMarkdown v-else-if="message.content" :source="message.content" />
            <p v-if="message.status === 'cancelled'" class="kern-body kern-body--small ui-muted">
              {{ t('assistant.chat.cancelled') }}
            </p>
            <p v-else-if="message.status === 'refused'" class="kern-body">
              {{ t('assistant.chat.refused') }}
            </p>

            <UiAlert
              v-if="message.escalation"
              variant="warning"
              :title="t('assistant.escalation.title')"
              class="as-message__escalation"
            >
              <p class="kern-body">
                {{ t(`assistant.escalation.reason.${message.escalation.reason}`) }}
              </p>
              <p class="kern-body">
                {{
                  message.escalation.requestCreated
                    ? t('assistant.escalation.created')
                    : t('assistant.escalation.alreadyInformed')
                }}
              </p>
            </UiAlert>

            <div v-if="message.sources.length" class="as-message__sources">
              <p class="kern-label kern-label--small">{{ t('assistant.chat.sources') }}</p>
              <ol>
                <li
                  v-for="source in message.sources"
                  :key="source.key"
                  class="kern-body kern-body--small"
                >
                  <a
                    v-if="source.external"
                    :href="source.href"
                    class="kern-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {{ source.title }}
                    <UiIcon name="open-in-new" size="sm" />
                    <span class="kern-sr-only">{{ t('assistant.chat.newTab') }}</span>
                  </a>
                  <NuxtLink v-else :to="source.href" class="kern-link">{{ source.title }}</NuxtLink>
                </li>
              </ol>
            </div>
            <p v-if="message.blockedClasses.length" class="kern-body kern-body--small ui-muted">
              {{ t('assistant.chat.blocked') }}
              {{
                message.blockedClasses
                  .map((dataClass) => t(`assistant.dataClass.${dataClass}.name`))
                  .join(', ')
              }}.
            </p>
            <p v-if="message.limitedByShare" class="kern-body kern-body--small ui-muted">
              {{ t('assistant.share.limitedAnswer') }}
            </p>
          </li>
        </ol>
      </div>

      <!-- The growing text is not a live region: screen readers hear the finished answer
           once, from the log. Only the short phase line is announced. -->
      <div v-if="phase" class="as-message as-message--assistant" data-testid="draft">
        <p class="kern-label as-message__author">
          <UiIcon name="auto-awesome" size="sm" />
          {{ t('assistant.chat.author.assistant') }}
        </p>
        <div v-if="draft" aria-busy="true">
          <UiMarkdown :source="draft" />
        </div>
        <p class="kern-body kern-body--small ui-muted as-phase" role="status">
          <span class="as-phase__dots" aria-hidden="true"><span /><span /><span /></span>
          {{ t(`assistant.chat.phase.${phase}`) }}
        </p>
      </div>

      <UiAlert v-if="failure" variant="danger" :title="failure" live="alert" />

      <form v-if="!readOnly" class="as-form" novalidate @submit.prevent="send">
        <UiTextarea
          v-model="input"
          :label="t('assistant.chat.input')"
          :hint="t('assistant.chat.inputHint')"
          :rows="3"
          :maxlength="4000"
          required
        />
        <div class="ui-row ui-row--end">
          <UiButton v-if="pending" variant="secondary" icon="close" @click="cancel">{{
            t('assistant.chat.cancel')
          }}</UiButton>
          <UiButton type="submit" icon="send" :loading="pending">{{
            t('assistant.chat.send')
          }}</UiButton>
        </div>
      </form>
    </section>
  </div>

  <AssistantShareDialog
    v-if="conversationId && !readOnly"
    v-model:open="shareOpen"
    :conversation-id="conversationId"
    :team-name="conversationTeamName"
    :shared-with="sharedWith"
    :shareable="shareable"
    @saved="onShared"
  />

  <UiCard
    v-if="status && status.teams.length"
    :title="t('assistant.consent.title')"
    :subline="t('assistant.consent.text')"
  >
    <p class="kern-body kern-body--small">{{ t('assistant.consent.advisoryNote') }}</p>
    <fieldset v-for="team in status.teams" :key="team.id" class="kern-fieldset as-consent">
      <legend class="kern-label">{{ team.name }}</legend>
      <UiCheckbox
        v-for="area in CONSENT_AREAS"
        :key="area"
        :model-value="team.consent[area]"
        :label="t(`assistant.consent.area.${area}.name`)"
        :hint="t(`assistant.consent.area.${area}.hint`)"
        @update:model-value="setConsent(team, area, $event)"
      />
    </fieldset>
  </UiCard>
</template>
