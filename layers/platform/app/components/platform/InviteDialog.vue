<script setup lang="ts">
import type { AdminInvitedDto, PlatformOrganizationDto } from '#layers/platform/shared/schemas'

/** Invites an admin into an existing organization (I8), e.g. after the last one left. */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ organization: Pick<PlatformOrganizationDto, 'id' | 'name'> }>()
const emit = defineEmits<{ invited: [result: AdminInvitedDto, email: string] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const email = ref('')
const submitted = ref(false)
const busy = ref(false)
watch(open, (isOpen) => {
  if (!isOpen) return
  email.value = ''
  submitted.value = false
})
const error = computed(() =>
  submitted.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())
    ? t('platform.createDialog.errors.email')
    : null,
)

async function submit() {
  submitted.value = true
  if (error.value) return
  busy.value = true
  try {
    const result = await $fetch<AdminInvitedDto>(
      `/api/platform/organizations/${props.organization.id}/admin-invitations`,
      { method: 'POST', body: { email: email.value } },
    )
    open.value = false
    emit('invited', result, email.value.trim().toLowerCase())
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
    :title="t('platform.inviteDialog.title', { name: organization.name })"
  >
    <form class="ui-form" novalidate @submit.prevent="submit">
      <p class="kern-body">{{ t('platform.inviteDialog.intro') }}</p>
      <UiInput
        v-model="email"
        type="email"
        :label="t('platform.inviteDialog.email')"
        :hint="t('platform.createDialog.adminEmailHint')"
        :error="error"
        autocomplete="off"
        required
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton icon="person-add" :loading="busy" @click="submit">
        {{ t('platform.inviteDialog.submit') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
