<script setup lang="ts">
import type { TaskDto, TaskStatus } from '#layers/core/shared/schemas'
import { TASK_STATUSES } from '#layers/core/shared/schemas'

/** Task list with status changes and creation. Used on /aufgaben and in team tabs. */
const props = defineProps<{
  /** Restrict to one team (team detail page). */
  teamId?: string
  /** Heading level for the empty state. */
  level?: 2 | 3
}>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { session } = useSession()
const { isAdvisoryTeam, can } = usePermissions()

const teamFilter = ref('')
const query = computed(() => ({ teamId: props.teamId ?? (teamFilter.value || undefined) }))
const {
  data: tasks,
  refresh,
  status,
} = await useFetch<TaskDto[]>('/api/tasks', { query, default: () => [] })
const { data: teams } = await useFetch('/api/teams', {
  default: () => [],
  immediate: !props.teamId,
})

const openTasks = computed(() =>
  tasks.value.filter((task) => task.status === 'open' || task.status === 'in_progress'),
)
const closedTasks = computed(() =>
  tasks.value.filter((task) => task.status === 'done' || task.status === 'cancelled'),
)
const statusOptions = TASK_STATUSES.map((value) => ({
  value,
  label: t(`core.tasks.status.${value}`),
}))
const today = format.today()

// --- create -----------------------------------------------------------------
const dialogOpen = ref(false)
const saving = ref(false)
const form = reactive({
  title: '',
  description: '',
  teamId: '',
  dueDate: '',
  kind: 'task',
  audience: 'team',
})
const formError = ref<string | null>(null)

const teamOptions = computed(() => {
  const list = isAdvisoryTeam.value ? teams.value : (session.value?.teams ?? [])
  return list.map((team) => ({ value: team.id, label: team.name }))
})

function openDialog() {
  Object.assign(form, {
    title: '',
    description: '',
    teamId: props.teamId ?? (isAdvisoryTeam.value ? '' : (session.value?.teams[0]?.id ?? '')),
    dueDate: '',
    kind: 'task',
    audience: 'team',
  })
  formError.value = null
  dialogOpen.value = true
}

async function create() {
  if (!form.title.trim()) {
    formError.value = t('errors.validation_failed')
    return
  }
  saving.value = true
  formError.value = null
  try {
    await $fetch('/api/tasks', {
      method: 'POST',
      body: {
        title: form.title,
        description: form.description,
        teamId: form.teamId || null,
        dueDate: form.dueDate || null,
        kind: form.kind,
        audience: form.audience,
      },
    })
    dialogOpen.value = false
    toast.success(t('ui.saved'))
    await refresh()
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

async function setStatus(task: TaskDto, next: TaskStatus) {
  try {
    await $fetch(`/api/tasks/${task.id}`, { method: 'PATCH', body: { status: next } })
    toast.success(t('ui.saved'))
  } catch (error) {
    toast.error(apiError(error))
  }
  await refresh()
}

async function remove(task: TaskDto) {
  if (!window.confirm(t('core.tasks.deleteConfirm', { title: task.title }))) return
  try {
    await $fetch(`/api/tasks/${task.id}`, { method: 'DELETE' })
    toast.success(t('ui.deleted'))
  } catch (error) {
    toast.error(apiError(error))
  }
  await refresh()
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <div class="ui-row ui-row--between">
      <UiSelect
        v-if="!teamId && isAdvisoryTeam"
        v-model="teamFilter"
        class="task-list__filter"
        :label="t('core.tasks.filterTeam')"
        :options="teamOptions"
        :placeholder="t('core.tasks.allTeams')"
        required
      />
      <span v-else />
      <UiButton v-if="isAdvisoryTeam || teamOptions.length" icon="add" @click="openDialog">
        {{ t('core.tasks.create') }}
      </UiButton>
    </div>

    <UiLoader v-if="status === 'pending' && !tasks.length" />
    <UiEmptyState
      v-else-if="!openTasks.length"
      icon="task-alt"
      :title="t('core.tasks.empty.title')"
      :level="level ?? 2"
    >
      <p>{{ isAdvisoryTeam ? t('core.tasks.empty.advisory') : t('core.tasks.empty.founder') }}</p>
    </UiEmptyState>

    <ul v-if="openTasks.length" class="ui-plain-list task-list">
      <li v-for="task in openTasks" :key="task.id" class="task-list__item">
        <div class="task-list__main">
          <p class="kern-body task-list__title">
            <UiIcon
              v-if="task.kind === 'milestone'"
              name="flag"
              size="sm"
              :label="t('core.tasks.kind.milestone')"
            />
            <strong>{{ task.title }}</strong>
          </p>
          <p v-if="task.description" class="kern-body kern-body--small task-list__description">
            {{ task.description }}
          </p>
          <div class="ui-row">
            <UiBadge v-if="!teamId && task.teamName" variant="neutral">{{ task.teamName }}</UiBadge>
            <UiBadge v-if="task.audience === 'advisors'" variant="warning">{{
              t('core.tasks.audience.advisors')
            }}</UiBadge>
            <UiBadge v-if="task.kind !== 'task'" variant="info">{{
              t(`core.tasks.kind.${task.kind}`)
            }}</UiBadge>
            <UiBadge v-if="task.sourceType && task.sourceType !== 'manual'" variant="neutral">
              {{ t(`core.tasks.source.${task.sourceType}`) }}
            </UiBadge>
            <span
              v-if="task.dueDate"
              class="kern-body kern-body--small"
              :class="task.dueDate < today ? 'task-list__overdue' : 'ui-muted'"
            >
              {{
                task.dueDate < today
                  ? t('core.tasks.overdue', { date: format.day(task.dueDate) })
                  : t('core.tasks.due', { date: format.day(task.dueDate) })
              }}
            </span>
          </div>
          <CoreLinks
            :links="task.links"
            :endpoint="`/api/tasks/${task.id}/links`"
            :context="task.title"
            :can-add="can('core.task.update', { teamId: task.teamId })"
            @changed="refresh"
          />
        </div>
        <div class="task-list__actions">
          <UiSelect
            :model-value="task.status"
            :label="t('core.tasks.changeStatus', { title: task.title })"
            :options="statusOptions"
            hide-label
            required
            @update:model-value="setStatus(task, $event as TaskStatus)"
          />
          <UiButton
            v-if="can('core.task.delete', { teamId: task.teamId })"
            variant="tertiary"
            icon="delete"
            icon-only
            @click="remove(task)"
          >
            {{ t('ui.actions.delete') }}: {{ task.title }}
          </UiButton>
        </div>
      </li>
    </ul>

    <details v-if="closedTasks.length" class="kern-details">
      <summary class="kern-details__header">
        <span class="kern-title">{{
          t('core.tasks.showDone', { count: closedTasks.length })
        }}</span>
      </summary>
      <div class="kern-details__body">
        <ul class="ui-plain-list task-list">
          <li
            v-for="task in closedTasks"
            :key="task.id"
            class="task-list__item task-list__item--closed"
          >
            <div class="task-list__main">
              <p class="kern-body task-list__title">{{ task.title }}</p>
              <div class="ui-row">
                <UiBadge v-if="!teamId && task.teamName" variant="neutral">{{
                  task.teamName
                }}</UiBadge>
                <UiBadge :variant="task.status === 'done' ? 'success' : 'neutral'">{{
                  t(`core.tasks.status.${task.status}`)
                }}</UiBadge>
              </div>
              <CoreLinks
                :links="task.links"
                :endpoint="`/api/tasks/${task.id}/links`"
                :context="task.title"
                @changed="refresh"
              />
            </div>
            <div class="task-list__actions">
              <UiSelect
                :model-value="task.status"
                :label="t('core.tasks.changeStatus', { title: task.title })"
                :options="statusOptions"
                hide-label
                required
                @update:model-value="setStatus(task, $event as TaskStatus)"
              />
            </div>
          </li>
        </ul>
      </div>
    </details>

    <UiDialog v-model:open="dialogOpen" :title="t('core.tasks.createTitle')">
      <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
      <form id="task-form" class="ui-form" novalidate @submit.prevent="create">
        <UiInput
          v-model="form.title"
          :label="t('core.tasks.fields.title')"
          required
          :maxlength="200"
        />
        <UiTextarea
          v-model="form.description"
          :label="t('core.tasks.fields.description')"
          :rows="3"
        />
        <UiSelect
          v-if="!teamId"
          v-model="form.teamId"
          :label="t('core.tasks.fields.team')"
          :options="teamOptions"
          :placeholder="isAdvisoryTeam ? t('core.tasks.fields.noTeam') : undefined"
          required
        />
        <UiInput v-model="form.dueDate" :label="t('core.tasks.fields.dueDate')" type="date" />
        <template v-if="isAdvisoryTeam">
          <UiSelect
            v-model="form.kind"
            :label="t('core.tasks.fields.kind')"
            :options="[
              { value: 'task', label: t('core.tasks.kind.task') },
              { value: 'milestone', label: t('core.tasks.kind.milestone') },
            ]"
            required
          />
          <UiSelect
            v-if="form.teamId"
            v-model="form.audience"
            :label="t('core.tasks.fields.audience')"
            :options="[
              { value: 'team', label: t('core.tasks.audience.team') },
              { value: 'advisors', label: t('core.tasks.audience.advisors') },
            ]"
            required
          />
        </template>
      </form>
      <template #footer>
        <UiButton variant="secondary" @click="dialogOpen = false">{{
          t('ui.actions.cancel')
        }}</UiButton>
        <UiButton type="submit" form="task-form" :loading="saving">{{
          t('ui.actions.save')
        }}</UiButton>
      </template>
    </UiDialog>
  </div>
</template>
