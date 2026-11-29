<script setup lang="ts">
/**
 * Deletes an archived team for good (M3). The admin types the team's name to
 * confirm; the server checks the right and the status again.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ team: { id: string; name: string } }>()
const emit = defineEmits<{ deleted: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const name = ref('')
const submitted = ref(false)
const busy = ref(false)
watch(open, (isOpen) => {
  if (isOpen) {
    name.value = ''
    submitted.value = false
  }
})
const matches = computed(() => name.value.trim() === props.team.name)
const error = computed(() =>
  submitted.value && !matches.value
    ? t('crm.teamDelete.mismatch', { team: props.team.name })
    : null,
)

async function confirm() {
  submitted.value = true
  if (!matches.value) return
  busy.value = true
  try {
    await $fetch(`/api/teams/${props.team.id}`, { method: 'DELETE' })
    toast.success(t('crm.teamDelete.deleted', { team: props.team.name }))
    open.value = false
    emit('deleted')
  } catch (caught) {
    toast.error(apiError(caught))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="t('crm.teamDelete.title')">
    <form class="ui-form" novalidate @submit.prevent="confirm">
      <UiAlert variant="danger" :title="t('crm.teamDelete.warning')">
        <p class="kern-body">{{ t('crm.teamDelete.text', { team: team.name }) }}</p>
      </UiAlert>
      <p class="kern-body">{{ t('crm.teamDelete.export') }}</p>
      <UiInput
        v-model="name"
        :label="t('crm.teamDelete.confirmLabel')"
        :error="error"
        autocomplete="off"
        required
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton icon="delete-forever" :loading="busy" @click="confirm">
        {{ t('crm.teamDelete.confirm') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
