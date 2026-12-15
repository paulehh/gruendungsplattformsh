<script setup lang="ts">
import type { LinkDto } from '#layers/core/shared/links'
import { linkCreateSchema, linkHost } from '#layers/core/shared/links'

/**
 * Links to files elsewhere (N1) on a team, task or note: list, add, remove.
 * The platform stores title and address only; links open in a new tab and
 * nothing is fetched. `endpoint` takes POST (add) and DELETE `/<link id>`.
 */
const props = defineProps<{
  links: LinkDto[]
  endpoint: string
  /** Name of the object for accessible names, e.g. the task title. */
  context: string
  canAdd?: boolean
}>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

// Defence in depth: the server only stores `https:` addresses.
const shown = computed(() => props.links.filter((link) => link.url.startsWith('https://')))

const open = ref(false)
// Mounted on first use only: long task lists would otherwise carry one dialog per task.
const dialogMounted = ref(false)
const saving = ref(false)
const formId = useId()
const form = reactive({ title: '', url: '' })
const errors = reactive<{ title: string | null; url: string | null }>({ title: null, url: null })
const formError = ref<string | null>(null)

function openDialog() {
  form.title = ''
  form.url = ''
  errors.title = null
  errors.url = null
  formError.value = null
  dialogMounted.value = true
  open.value = true
}

function validate(): boolean {
  const result = linkCreateSchema.safeParse(form)
  errors.title = null
  errors.url = null
  if (result.success) return true
  for (const issue of result.error.issues) {
    if (issue.path[0] === 'title') errors.title = t('core.links.errors.title')
    if (issue.path[0] === 'url') {
      errors.url = form.url.trim() ? t('core.links.errors.url') : t('core.links.errors.urlRequired')
    }
  }
  return false
}

async function save() {
  if (!validate()) return
  saving.value = true
  formError.value = null
  try {
    await $fetch(props.endpoint, { method: 'POST', body: { ...form } })
    open.value = false
    toast.success(t('core.links.added', { title: form.title.trim() }))
    emit('changed')
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

async function remove(link: LinkDto) {
  if (!window.confirm(t('core.links.removeConfirm', { title: link.title }))) return
  try {
    await $fetch(`${props.endpoint}/${link.id}`, { method: 'DELETE' })
    toast.success(t('core.links.removed', { title: link.title }))
  } catch (error) {
    toast.error(apiError(error))
  }
  emit('changed')
}
</script>

<template>
  <div v-if="shown.length || canAdd" class="core-links">
    <ul
      v-if="shown.length"
      class="ui-plain-list core-links__list"
      :aria-label="t('core.links.listLabel', { context })"
    >
      <li v-for="link in shown" :key="link.id" class="core-links__item">
        <UiIcon name="link" size="sm" />
        <span class="core-links__text">
          <a :href="link.url" class="kern-link" target="_blank" rel="noopener noreferrer">
            {{ link.title }}<span class="kern-sr-only"> {{ t('core.links.newTab') }}</span>
          </a>
          <span class="kern-body kern-body--small ui-muted core-links__host">{{
            linkHost(link.url)
          }}</span>
        </span>
        <UiButton
          v-if="link.removable"
          variant="tertiary"
          size="x-small"
          icon="delete"
          icon-only
          @click="remove(link)"
        >
          {{ t('core.links.remove', { title: link.title }) }}
        </UiButton>
      </li>
    </ul>
    <div v-if="canAdd">
      <UiButton
        variant="tertiary"
        size="small"
        icon="link"
        :aria-label="`${t('core.links.add')}: ${context}`"
        @click="openDialog"
      >
        {{ t('core.links.add') }}
      </UiButton>
    </div>

    <UiDialog v-if="dialogMounted" v-model:open="open" :title="t('core.links.dialogTitle')">
      <div class="ui-stack">
        <p class="kern-body">{{ t('core.links.dialogLead', { context }) }}</p>
        <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
        <form :id="formId" class="ui-form" novalidate @submit.prevent="save">
          <UiInput
            v-model="form.title"
            :label="t('core.links.fields.title')"
            :hint="t('core.links.fields.titleHint')"
            :error="errors.title"
            required
            :maxlength="200"
          />
          <UiInput
            v-model="form.url"
            type="url"
            :label="t('core.links.fields.url')"
            :hint="t('core.links.fields.urlHint')"
            :error="errors.url"
            required
            :maxlength="2000"
          />
        </form>
      </div>
      <template #footer>
        <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
        <UiButton type="submit" :form="formId" :loading="saving">{{
          t('ui.actions.save')
        }}</UiButton>
      </template>
    </UiDialog>
  </div>
</template>

<style scoped>
.core-links {
  display: flex;
  flex-direction: column;
  gap: var(--kern-metric-space-x-small);
  min-width: 0;
}
.core-links__list {
  display: flex;
  flex-direction: column;
  gap: var(--kern-metric-space-2x-small);
}
.core-links__item {
  display: flex;
  align-items: flex-start;
  gap: var(--kern-metric-space-x-small);
  min-width: 0;
}
/* Icon on the first line of a title that wraps. */
.core-links__item > .ui-icon {
  margin-block-start: 0.25em;
}
.core-links__text {
  flex: 1 1 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: var(--kern-metric-space-x-small);
  min-width: 0;
  overflow-wrap: anywhere;
}
.core-links__host {
  margin: 0;
}
</style>
