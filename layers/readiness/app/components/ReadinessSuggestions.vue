<script setup lang="ts">
import type {
  ModelDimensionDto,
  RoundDto,
  SuggestionDto,
  SuggestionStatus,
} from '#layers/readiness/shared/types'

/**
 * Suggestions for the next level of a round. The advisory team generates,
 * edits, releases or rejects them and assigns them as tasks; the founding
 * team only sees what has been released.
 */
const props = defineProps<{
  teamId: string
  round: RoundDto | null
  dimensions: ModelDimensionDto[]
  canManage: boolean
}>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { isModuleEnabled } = usePermissions()

const { data: all, refresh } = await useFetch<SuggestionDto[]>(
  () => `/api/readiness/teams/${props.teamId}/suggestions`,
  {
    default: () => [],
  },
)

const suggestions = computed(() => all.value.filter((entry) => entry.roundId === props.round?.id))
const groups = computed(() =>
  props.dimensions
    .map((dimension) => ({
      dimension,
      items: suggestions.value.filter((entry) => entry.dimensionId === dimension.id),
    }))
    .filter((group) => group.items.length > 0),
)
const hasSubmitted = computed(
  () => props.round?.self?.status === 'submitted' || props.round?.external?.status === 'submitted',
)
const aiAvailable = computed(() => isModuleEnabled('assistant'))

const STATUS_VARIANT: Record<SuggestionStatus, 'neutral' | 'success' | 'warning' | 'info'> = {
  proposed: 'neutral',
  approved: 'success',
  rejected: 'warning',
  converted: 'info',
}

// --- generate -----------------------------------------------------------------
const includeAi = ref(true)
const generating = ref(false)

async function generate() {
  if (!props.round) return
  generating.value = true
  try {
    const result = await $fetch<{ created: number; rule: number; ai: number; aiStatus: string }>(
      `/api/readiness/rounds/${props.round.id}/suggestions/generate`,
      { method: 'POST', body: { includeAi: includeAi.value && aiAvailable.value } },
    )
    await refresh()
    if (result.aiStatus === 'failed') toast.error(t('readiness.suggestions.aiFailed'))
    toast.success(
      result.created > 0
        ? t('readiness.suggestions.generated', { rule: result.rule, ai: result.ai })
        : t('readiness.suggestions.nothingNew'),
    )
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    generating.value = false
  }
}

// --- review -------------------------------------------------------------------
async function setStatus(entry: SuggestionDto, status: 'proposed' | 'approved' | 'rejected') {
  try {
    await $fetch(`/api/readiness/suggestions/${entry.id}`, { method: 'PATCH', body: { status } })
    toast.success(t(`readiness.suggestions.done.${status}`))
  } catch (error) {
    toast.error(apiError(error))
  }
  await refresh()
}

const editing = ref<SuggestionDto | null>(null)
const editOpen = ref(false)
const editForm = reactive({ title: '', description: '' })
const saving = ref(false)
const dialogError = ref<string | null>(null)

function openEdit(entry: SuggestionDto) {
  editing.value = entry
  editForm.title = entry.title
  editForm.description = entry.description
  dialogError.value = null
  editOpen.value = true
}

async function saveEdit() {
  if (!editing.value) return
  saving.value = true
  dialogError.value = null
  try {
    await $fetch(`/api/readiness/suggestions/${editing.value.id}`, {
      method: 'PATCH',
      body: { ...editForm },
    })
    editOpen.value = false
    toast.success(t('ui.saved'))
    await refresh()
  } catch (error) {
    dialogError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

const converting = ref<SuggestionDto | null>(null)
const convertOpen = ref(false)
const convertForm = reactive({ kind: 'task', dueDate: '' })

function openConvert(entry: SuggestionDto) {
  converting.value = entry
  convertForm.kind = 'task'
  convertForm.dueDate = ''
  dialogError.value = null
  convertOpen.value = true
}

async function convert() {
  if (!converting.value) return
  saving.value = true
  dialogError.value = null
  try {
    await $fetch(`/api/readiness/suggestions/${converting.value.id}/convert`, {
      method: 'POST',
      body: { kind: convertForm.kind, dueDate: convertForm.dueDate || null },
    })
    convertOpen.value = false
    toast.success(t('readiness.suggestions.done.converted'))
    await refresh()
  } catch (error) {
    dialogError.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <UiCard v-if="canManage" :title="t('readiness.suggestions.generateTitle')" :level="3">
      <p class="kern-body">{{ t('readiness.suggestions.generateText') }}</p>
      <UiCheckbox
        v-if="aiAvailable"
        v-model="includeAi"
        :label="t('readiness.suggestions.includeAi')"
        :hint="t('readiness.suggestions.includeAiHint')"
      />
      <UiAlert
        v-if="!hasSubmitted"
        variant="info"
        :title="t('readiness.suggestions.needsAssessment')"
      />
      <template #footer>
        <UiButton
          icon="lightbulb"
          :loading="generating"
          :disabled="!hasSubmitted"
          @click="generate"
        >
          {{ t('readiness.suggestions.generate') }}
        </UiButton>
      </template>
    </UiCard>

    <UiEmptyState
      v-if="groups.length === 0"
      icon="lightbulb"
      :title="t('readiness.suggestions.empty.title')"
      :level="3"
    >
      <p>
        {{
          canManage
            ? t('readiness.suggestions.empty.advisory')
            : t('readiness.suggestions.empty.team')
        }}
      </p>
    </UiEmptyState>

    <section v-for="group in groups" :key="group.dimension.id" class="ui-stack">
      <h3 class="kern-heading-small">{{ group.dimension.name }}</h3>
      <ul class="ui-plain-list ui-stack ui-stack--sm">
        <li
          v-for="entry in group.items"
          :key="entry.id"
          class="rd-suggestion"
          :class="`rd-suggestion--${entry.status}`"
        >
          <div class="rd-suggestion__main">
            <div class="ui-row">
              <UiBadge variant="neutral">{{
                t('readiness.suggestions.target', { n: entry.targetLevel })
              }}</UiBadge>
              <UiBadge :variant="entry.source === 'ai' ? 'info' : 'neutral'">
                {{ t(`readiness.suggestions.source.${entry.source}`) }}
              </UiBadge>
              <UiBadge :variant="STATUS_VARIANT[entry.status]">{{
                t(`readiness.suggestions.status.${entry.status}`)
              }}</UiBadge>
            </div>
            <p class="kern-body">
              <strong>{{ entry.title }}</strong>
            </p>
            <p v-if="entry.description" class="kern-body kern-body--small rd-prewrap">
              {{ entry.description }}
            </p>
            <p v-if="entry.sources.length" class="kern-body kern-body--small">
              {{ t('readiness.suggestions.sources') }}
              <template v-for="(source, index) in entry.sources" :key="source.articleId">
                <template v-if="index > 0">, </template>
                <NuxtLink :to="`/wissen/${source.slug}`" class="kern-link">{{
                  source.title
                }}</NuxtLink>
              </template>
            </p>
          </div>
          <div v-if="canManage && entry.status !== 'converted'" class="rd-suggestion__actions">
            <UiButton variant="tertiary" size="small" icon="edit" @click="openEdit(entry)">
              {{ t('ui.actions.edit') }}<span class="kern-sr-only">: {{ entry.title }}</span>
            </UiButton>
            <UiButton
              v-if="entry.status === 'proposed'"
              variant="secondary"
              size="small"
              icon="check"
              @click="setStatus(entry, 'approved')"
            >
              {{ t('readiness.suggestions.approve')
              }}<span class="kern-sr-only">: {{ entry.title }}</span>
            </UiButton>
            <UiButton
              v-if="entry.status === 'proposed' || entry.status === 'approved'"
              variant="tertiary"
              size="small"
              icon="block"
              @click="setStatus(entry, 'rejected')"
            >
              {{ t('readiness.suggestions.reject')
              }}<span class="kern-sr-only">: {{ entry.title }}</span>
            </UiButton>
            <UiButton
              v-if="entry.status === 'rejected'"
              variant="tertiary"
              size="small"
              icon="refresh"
              @click="setStatus(entry, 'proposed')"
            >
              {{ t('readiness.suggestions.restore')
              }}<span class="kern-sr-only">: {{ entry.title }}</span>
            </UiButton>
            <UiButton
              v-if="entry.status !== 'rejected'"
              size="small"
              icon="task-alt"
              @click="openConvert(entry)"
            >
              {{ t('readiness.suggestions.assign')
              }}<span class="kern-sr-only">: {{ entry.title }}</span>
            </UiButton>
          </div>
        </li>
      </ul>
    </section>

    <UiDialog v-model:open="editOpen" :title="t('readiness.suggestions.editTitle')">
      <UiAlert v-if="dialogError" variant="danger" :title="dialogError" live="alert" />
      <form id="rd-suggestion-edit" class="ui-form" novalidate @submit.prevent="saveEdit">
        <UiInput
          v-model="editForm.title"
          :label="t('readiness.suggestions.fields.title')"
          required
          :maxlength="200"
        />
        <UiTextarea
          v-model="editForm.description"
          :label="t('readiness.suggestions.fields.description')"
          :rows="5"
        />
      </form>
      <template #footer>
        <UiButton variant="secondary" @click="editOpen = false">{{
          t('ui.actions.cancel')
        }}</UiButton>
        <UiButton type="submit" form="rd-suggestion-edit" :loading="saving">{{
          t('ui.actions.save')
        }}</UiButton>
      </template>
    </UiDialog>

    <UiDialog v-model:open="convertOpen" :title="t('readiness.suggestions.assignTitle')">
      <UiAlert v-if="dialogError" variant="danger" :title="dialogError" live="alert" />
      <p class="kern-body">
        <strong>{{ converting?.title }}</strong>
      </p>
      <p class="kern-body kern-body--small ui-muted">{{ t('readiness.suggestions.assignText') }}</p>
      <form id="rd-suggestion-convert" class="ui-form" novalidate @submit.prevent="convert">
        <UiSelect
          v-model="convertForm.kind"
          :label="t('core.tasks.fields.kind')"
          :options="[
            { value: 'task', label: t('core.tasks.kind.task') },
            { value: 'milestone', label: t('core.tasks.kind.milestone') },
          ]"
          required
        />
        <UiInput
          v-model="convertForm.dueDate"
          :label="t('core.tasks.fields.dueDate')"
          type="date"
        />
      </form>
      <template #footer>
        <UiButton variant="secondary" @click="convertOpen = false">{{
          t('ui.actions.cancel')
        }}</UiButton>
        <UiButton type="submit" form="rd-suggestion-convert" :loading="saving">
          {{ t('readiness.suggestions.assign') }}
        </UiButton>
      </template>
    </UiDialog>
  </div>
</template>
