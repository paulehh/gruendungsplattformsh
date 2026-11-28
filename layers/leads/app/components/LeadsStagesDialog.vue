<script setup lang="ts">
import { DEFAULT_STAGE_KEYS } from '#layers/leads/shared/pipeline'
import type { LeadsStageDto } from '#layers/leads/shared/schemas'
import { LEADS_MAX_STAGES } from '#layers/leads/shared/schemas'

/**
 * Edit the team's pipeline: rename, reorder (buttons, no dragging), add and
 * remove stages. A new pipeline starts with suggested stages.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ teamId: string; stages: LeadsStageDto[] }>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()
const listId = useId()

interface Row {
  key: string
  id?: string
  name: string
  error: string | null
}

const rows = ref<Row[]>([])
const formError = ref<string | null>(null)
const announcement = ref('')
const saving = ref(false)
let counter = 0
const newKey = () => `new-${++counter}`

watch(open, (isOpen) => {
  if (!isOpen) return
  rows.value = props.stages.length
    ? props.stages.map((stage) => ({ key: stage.id, id: stage.id, name: stage.name, error: null }))
    : DEFAULT_STAGE_KEYS.map((key) => ({
        key: newKey(),
        name: t(`leads.stages.defaults.${key}`),
        error: null,
      }))
  formError.value = null
  announcement.value = ''
})

/** Contacts that leave the pipeline because their stage is no longer listed. */
const leaving = computed(() =>
  props.stages
    .filter((stage) => !rows.value.some((row) => row.id === stage.id))
    .reduce((sum, stage) => sum + stage.contactCount, 0),
)

const label = (row: Row, index: number) =>
  row.name.trim() || t('leads.stages.unnamed', { position: index + 1 })

function focusRow(key: string, part: 'input' | 'up' | 'down' = 'input') {
  const target = part === 'input' ? 'input' : `[data-part="${part}"]`
  nextTick(() => {
    document
      .querySelector<HTMLElement>(`#${CSS.escape(listId)} [data-row="${key}"] ${target}`)
      ?.focus()
  })
}

function add() {
  const row: Row = { key: newKey(), name: '', error: null }
  rows.value = [...rows.value, row]
  focusRow(row.key)
}

function move(index: number, step: -1 | 1) {
  const target = index + step
  if (target < 0 || target >= rows.value.length) return
  const next = [...rows.value]
  const [row] = next.splice(index, 1)
  next.splice(target, 0, row!)
  rows.value = next
  announcement.value = t('ui.kanban.position', {
    name: label(row!, target),
    column: t('leads.stages.title'),
    position: target + 1,
    total: next.length,
  })
  // Keep the focus on the same button unless the row reached the edge.
  const part =
    step === -1 ? (target === 0 ? 'down' : 'up') : target === next.length - 1 ? 'up' : 'down'
  focusRow(row!.key, part)
}

function remove(index: number) {
  const next = rows.value.filter((_, i) => i !== index)
  rows.value = next
  const neighbour = next[Math.min(index, next.length - 1)]
  if (neighbour) focusRow(neighbour.key)
}

async function submit() {
  const names = new Set<string>()
  for (const row of rows.value) {
    const name = row.name.trim().toLocaleLowerCase('de')
    row.error = !name
      ? t('leads.stages.nameRequired')
      : names.has(name)
        ? t('leads.stages.duplicate')
        : null
    names.add(name)
  }
  const invalid = rows.value.find((row) => row.error)
  if (invalid) {
    focusRow(invalid.key)
    return
  }
  saving.value = true
  formError.value = null
  try {
    await $fetch(`/api/leads/teams/${props.teamId}/stages`, {
      method: 'PUT',
      body: { stages: rows.value.map((row) => ({ id: row.id, name: row.name })) },
    })
    toast.success(t('leads.stages.saved'))
    open.value = false
    emit('saved')
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="t('leads.stages.title')">
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <p class="kern-body">{{ t('leads.stages.lead', { max: LEADS_MAX_STAGES }) }}</p>
    <p class="kern-sr-only" aria-live="polite" aria-atomic="true">{{ announcement }}</p>
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <ol :id="listId" class="ui-plain-list ui-stack leads-stages">
        <li v-for="(row, index) in rows" :key="row.key" :data-row="row.key" class="leads-stage">
          <UiInput
            v-model="row.name"
            class="leads-stage__name"
            :label="t('leads.stages.name', { position: index + 1 })"
            :error="row.error"
            :maxlength="60"
            autocomplete="off"
            required
          />
          <div class="ui-row leads-stage__actions">
            <UiButton
              variant="tertiary"
              size="small"
              icon="arrow-upward"
              icon-only
              data-part="up"
              :disabled="index === 0"
              @click="move(index, -1)"
            >
              {{ t('leads.stages.up', { name: label(row, index) }) }}
            </UiButton>
            <UiButton
              variant="tertiary"
              size="small"
              icon="arrow-downward"
              icon-only
              data-part="down"
              :disabled="index === rows.length - 1"
              @click="move(index, 1)"
            >
              {{ t('leads.stages.down', { name: label(row, index) }) }}
            </UiButton>
            <UiButton
              variant="tertiary"
              size="small"
              icon="delete"
              icon-only
              @click="remove(index)"
            >
              {{ t('leads.stages.remove', { name: label(row, index) }) }}
            </UiButton>
          </div>
        </li>
      </ol>
      <p v-if="!rows.length" class="kern-body ui-muted">{{ t('leads.stages.empty') }}</p>
      <div>
        <UiButton
          variant="secondary"
          icon="add"
          :disabled="rows.length >= LEADS_MAX_STAGES"
          @click="add"
        >
          {{ t('leads.stages.add') }}
        </UiButton>
      </div>
      <UiAlert
        v-if="leaving"
        variant="warning"
        :title="t('leads.stages.removeHint', { count: leaving }, leaving)"
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">
        {{ t('leads.stages.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
