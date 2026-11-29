<script setup lang="ts">
import type { PlatformOrganizationDto } from '#layers/platform/shared/schemas'

/** Renames an organization (I8); the slug stays. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ organization: Pick<PlatformOrganizationDto, 'id' | 'name'> }>()
const emit = defineEmits<{ renamed: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const name = ref('')
const submitted = ref(false)
const busy = ref(false)
watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = props.organization.name
  submitted.value = false
})
const error = computed(() =>
  submitted.value && name.value.trim().length < 2 ? t('platform.createDialog.errors.name') : null,
)

async function submit() {
  submitted.value = true
  if (error.value) return
  busy.value = true
  try {
    await $fetch(`/api/platform/organizations/${props.organization.id}`, {
      method: 'PATCH',
      body: { name: name.value },
    })
    toast.success(t('platform.renameDialog.renamed', { name: name.value.trim() }))
    open.value = false
    emit('renamed')
  } catch (caught) {
    toast.error(apiError(caught))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UiDialog
    v-model:open="open"
    :title="t('platform.renameDialog.title', { name: organization.name })"
  >
    <form class="ui-form" novalidate @submit.prevent="submit">
      <UiInput
        v-model="name"
        :label="t('platform.renameDialog.name')"
        :error="error"
        autocomplete="off"
        required
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton icon="save" :loading="busy" @click="submit">
        {{ t('platform.renameDialog.submit') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
