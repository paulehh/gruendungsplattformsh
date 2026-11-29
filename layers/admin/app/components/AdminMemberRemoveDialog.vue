<script setup lang="ts">
import type { MemberDto, MemberRemovalDto } from '#layers/admin/shared/schemas'

/**
 * Removes a person from the organization for good (I9). The admin types the
 * person's name to confirm; the server checks the right and the guards again.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ member: Pick<MemberDto, 'id' | 'name'> }>()
const emit = defineEmits<{ removed: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { canAccess } = usePermissions()

const name = ref('')
const submitted = ref(false)
const busy = ref(false)
watch(open, (isOpen) => {
  if (isOpen) {
    name.value = ''
    submitted.value = false
  }
})
const matches = computed(() => name.value.trim() === props.member.name.trim())
const error = computed(() =>
  submitted.value && !matches.value ? t('admin.members.removeDialog.mismatch') : null,
)

async function confirm() {
  submitted.value = true
  if (!matches.value) return
  busy.value = true
  try {
    const result = await $fetch<MemberRemovalDto>(`/api/admin/members/${props.member.id}`, {
      method: 'DELETE',
    })
    toast.success(
      t(result.accountDeleted ? 'admin.members.removedAccount' : 'admin.members.removed', {
        name: props.member.name,
      }),
    )
    open.value = false
    emit('removed')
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
    :title="t('admin.members.removeDialog.title', { name: member.name })"
  >
    <form class="ui-form" novalidate @submit.prevent="confirm">
      <UiAlert variant="danger" :title="t('admin.members.removeDialog.intro')">
        <ul class="kern-list kern-list--bullet">
          <li>{{ t('admin.members.removeDialog.deleted') }}</li>
          <li>{{ t('admin.members.removeDialog.kept') }}</li>
          <li>{{ t('admin.members.removeDialog.account') }}</li>
        </ul>
      </UiAlert>
      <p v-if="canAccess('transfer.subject_access.run')" class="kern-body">
        {{ t('admin.members.removeDialog.access') }}
        <NuxtLink to="/admin/datenauskunft" class="kern-link">{{
          t('admin.members.removeDialog.accessLink')
        }}</NuxtLink>
      </p>
      <UiInput
        v-model="name"
        :label="t('admin.members.removeDialog.confirm')"
        :hint="t('admin.members.removeDialog.confirmHint', { name: member.name })"
        :error="error"
        autocomplete="off"
        required
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton icon="delete-forever" :loading="busy" @click="confirm">
        {{ t('admin.members.removeDialog.submit') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
