<script setup lang="ts">
import type {
  OrganizationDeletedDto,
  PlatformOrganizationDto,
} from '#layers/platform/shared/schemas'

/**
 * Deletes an organization with all data (I8). The operator types the name to
 * confirm; the server compares it again.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ organization: Pick<PlatformOrganizationDto, 'id' | 'name'> }>()
const emit = defineEmits<{ deleted: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const name = ref('')
const submitted = ref(false)
const busy = ref(false)
watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = ''
  submitted.value = false
})
const matches = computed(() => name.value.trim() === props.organization.name.trim())
const error = computed(() =>
  submitted.value && !matches.value ? t('platform.deleteDialog.mismatch') : null,
)

async function confirm() {
  submitted.value = true
  if (!matches.value) return
  busy.value = true
  try {
    const result = await $fetch<OrganizationDeletedDto>(
      `/api/platform/organizations/${props.organization.id}`,
      { method: 'DELETE', body: { confirmName: name.value } },
    )
    toast.success(
      result.accountsDeleted
        ? t('platform.deleteDialog.deletedAccounts', {
            name: props.organization.name,
            count: result.accountsDeleted,
          })
        : t('platform.deleteDialog.deleted', { name: props.organization.name }),
    )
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
  <UiDialog
    v-model:open="open"
    :title="t('platform.deleteDialog.title', { name: organization.name })"
  >
    <form class="ui-form" novalidate @submit.prevent="confirm">
      <UiAlert variant="danger" :title="t('platform.deleteDialog.intro')">
        <ul class="kern-list kern-list--bullet">
          <li>{{ t('platform.deleteDialog.data') }}</li>
          <li>{{ t('platform.deleteDialog.accounts') }}</li>
          <li>{{ t('platform.deleteDialog.backup') }}</li>
        </ul>
      </UiAlert>
      <UiInput
        v-model="name"
        :label="t('platform.deleteDialog.confirm')"
        :hint="t('platform.deleteDialog.confirmHint', { name: organization.name })"
        :error="error"
        autocomplete="off"
        required
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton icon="delete-forever" :loading="busy" @click="confirm">
        {{ t('platform.deleteDialog.submit') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
