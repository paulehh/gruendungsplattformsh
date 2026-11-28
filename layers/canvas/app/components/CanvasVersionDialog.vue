<script setup lang="ts">
import { MAX_VERSION_NAME_LENGTH } from '#layers/canvas/shared/fields'
import type { CanvasVersionDto } from '#layers/canvas/shared/schemas'

/** Saves the current state of a board as a named version. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ boardId: string }>()
const emit = defineEmits<{ saved: [version: CanvasVersionDto] }>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()

const name = ref('')
const nameError = ref<string | null>(null)
const saving = ref(false)

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = t('canvas.versions.defaultName', { date: format.dateTime(new Date()) })
  nameError.value = null
})

async function save() {
  nameError.value = name.value.trim() ? null : t('canvas.versions.nameRequired')
  if (nameError.value) return
  saving.value = true
  try {
    const version = await $fetch<CanvasVersionDto>(`/api/canvas/boards/${props.boardId}/versions`, {
      method: 'POST',
      body: { name: name.value },
    })
    toast.success(t('canvas.versions.saved', { name: version.name }))
    emit('saved', version)
    open.value = false
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="t('canvas.versions.save')">
    <form id="cv-version-form" class="ui-form" novalidate @submit.prevent="save">
      <UiInput
        v-model="name"
        :label="t('canvas.versions.name')"
        :hint="t('canvas.versions.nameHint')"
        :error="nameError"
        :maxlength="MAX_VERSION_NAME_LENGTH"
        required
      />
    </form>
    <template #footer>
      <UiButton type="submit" form="cv-version-form" icon="save" :loading="saving">
        {{ t('canvas.versions.save') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
