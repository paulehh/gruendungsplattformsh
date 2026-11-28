<script setup lang="ts">
import type { DeadlineSuggestion } from '#layers/ip/shared/rights'
import { suggestDeadlines } from '#layers/ip/shared/rights'
import type { IpDeadlineDto, IpRightDto } from '#layers/ip/shared/schemas'

/**
 * Deadlines of a right: list with "done", edit and delete, a form for new
 * ones and typical deadlines computed from the filing and priority dates.
 */
const props = defineProps<{ right: IpRightDto; editable: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { relative, state, reminderLabel, today } = useIpFormat()

const dialogOpen = ref(false)
const selected = ref<IpDeadlineDto | null>(null)
const preset = ref<{ title: string; dueDate: string } | null>(null)

function openDialog(deadline: IpDeadlineDto | null, prefill?: { title: string; dueDate: string }) {
  selected.value = deadline
  preset.value = prefill ?? null
  dialogOpen.value = true
}

const suggestionTitle = (suggestion: DeadlineSuggestion) =>
  t(`ip.suggestions.codes.${suggestion.code}`)

const suggestions = computed(() =>
  suggestDeadlines(props.right, today.value).map((suggestion) => ({
    ...suggestion,
    title: suggestionTitle(suggestion),
    taken: props.right.deadlines.some(
      (deadline) =>
        deadline.dueDate === suggestion.dueDate || deadline.title === suggestionTitle(suggestion),
    ),
  })),
)
const openSuggestions = computed(() => suggestions.value.filter((entry) => !entry.taken))

function reminderSummary(deadline: IpDeadlineDto): string {
  if (deadline.reminderDays.length === 0) return t('ip.deadlines.noReminder')
  return t('ip.deadlines.reminderSummary', {
    days: deadline.reminderDays.map((days) => reminderLabel(days)).join(', '),
  })
}

async function setDone(deadline: IpDeadlineDto, done: boolean) {
  try {
    await $fetch(`/api/ip/deadlines/${deadline.id}`, { method: 'PATCH', body: { done } })
    toast.success(done ? t('ip.deadlines.doneSaved') : t('ip.deadlines.reopened'))
    emit('changed')
  } catch (error) {
    toast.error(apiError(error))
  }
}

async function remove(deadline: IpDeadlineDto) {
  if (!window.confirm(t('ip.deadlines.deleteConfirm', { title: deadline.title }))) return
  try {
    await $fetch(`/api/ip/deadlines/${deadline.id}`, { method: 'DELETE' })
    toast.success(t('ip.deadlines.deleted'))
    emit('changed')
  } catch (error) {
    toast.error(apiError(error))
  }
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div v-if="editable">
      <UiButton icon="add" variant="secondary" @click="openDialog(null)">
        {{ t('ip.deadlines.add') }}
      </UiButton>
    </div>

    <p v-if="right.deadlines.length === 0" class="kern-body ui-muted">
      {{ t('ip.deadlines.empty') }}
    </p>
    <ul v-else class="ui-plain-list ui-stack ui-divided" :aria-label="t('ip.deadlines.listLabel')">
      <li
        v-for="deadline in right.deadlines"
        :key="deadline.id"
        class="ip-deadline"
        :class="{ 'ip-deadline--done': deadline.done }"
      >
        <div class="ip-deadline__main">
          <p class="kern-body">
            <time :datetime="deadline.dueDate" class="ui-nowrap">
              <strong>{{ format.day(deadline.dueDate) }}</strong>
            </time>
            · {{ deadline.title }}
          </p>
          <p class="ip-deadline-meta">
            <UiBadge :variant="state(deadline).variant">{{ state(deadline).label }}</UiBadge>
            <span class="kern-body kern-body--small">
              <template v-if="deadline.done && deadline.doneAt">
                {{ t('ip.deadlines.doneOn', { date: format.date(deadline.doneAt) }) }}
              </template>
              <template v-else>{{ relative(deadline.dueDate) }}</template>
            </span>
          </p>
          <p class="kern-body kern-body--small ui-muted">{{ reminderSummary(deadline) }}</p>
          <p v-if="deadline.note" class="kern-body kern-body--small ip-prewrap">
            {{ deadline.note }}
          </p>
        </div>
        <div v-if="editable" class="ip-deadline__actions">
          <UiCheckbox
            :model-value="deadline.done"
            :label="t('ip.deadlines.markDone')"
            :sr-suffix="deadline.title"
            @update:model-value="setDone(deadline, $event)"
          />
          <div class="ui-row">
            <UiButton
              variant="tertiary"
              size="small"
              icon="edit"
              :aria-label="t('ip.deadlines.editLabel', { title: deadline.title })"
              @click="openDialog(deadline)"
            >
              {{ t('ip.deadlines.edit') }}
            </UiButton>
            <UiButton
              variant="tertiary"
              size="small"
              icon="delete"
              :aria-label="t('ip.deadlines.deleteLabel', { title: deadline.title })"
              @click="remove(deadline)"
            >
              {{ t('ip.deadlines.delete') }}
            </UiButton>
          </div>
        </div>
      </li>
    </ul>

    <section v-if="editable" class="ui-stack ip-suggestions" aria-labelledby="ip-suggestions">
      <h3 id="ip-suggestions" class="kern-title kern-title--small">
        {{ t('ip.suggestions.title') }}
      </h3>
      <p class="kern-body kern-body--small">{{ t('ip.suggestions.lead') }}</p>
      <p v-if="suggestions.length === 0" class="kern-body kern-body--small ui-muted">
        {{ t('ip.suggestions.none') }}
      </p>
      <p v-else-if="openSuggestions.length === 0" class="kern-body kern-body--small ui-muted">
        {{ t('ip.suggestions.allTaken') }}
      </p>
      <ul v-else class="ui-plain-list ui-stack ui-stack--sm">
        <li v-for="suggestion in openSuggestions" :key="suggestion.code" class="ip-suggestion">
          <p class="kern-body">
            <strong>{{ format.day(suggestion.dueDate) }}</strong> · {{ suggestion.title }}
            <span class="kern-body--small ui-muted">
              ({{ t(`ip.suggestions.basis.${suggestion.basis}`) }})
            </span>
          </p>
          <UiButton
            variant="secondary"
            size="small"
            icon="add"
            :aria-label="t('ip.suggestions.takeLabel', { title: suggestion.title })"
            @click="openDialog(null, { title: suggestion.title, dueDate: suggestion.dueDate })"
          >
            {{ t('ip.suggestions.take') }}
          </UiButton>
        </li>
      </ul>
    </section>

    <IpDeadlineDialog
      v-if="editable"
      v-model:open="dialogOpen"
      :right-id="right.id"
      :deadline="selected"
      :preset="preset"
      @saved="emit('changed')"
    />
  </div>
</template>
