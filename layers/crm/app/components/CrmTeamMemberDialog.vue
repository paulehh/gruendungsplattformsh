<script setup lang="ts">
import type { CrmTeamMemberCandidate } from '#layers/crm/shared/schemas'

/**
 * Adds a founder of the organization to the team, or changes the role of a
 * member inside the team (`member` given).
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  teamId: string
  /** Change the role of this member; omit to add a person. */
  member?: { userId: string; name: string; position: string | null } | null
}>()
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const formId = useId()

const form = reactive({ userId: '', position: '' })
const personError = ref<string | null>(null)
const formError = ref<string | null>(null)
const saving = ref(false)
const candidates = ref<CrmTeamMemberCandidate[] | null>(null)

watch(open, async (isOpen) => {
  if (!isOpen) return
  Object.assign(form, { userId: '', position: props.member?.position ?? '' })
  personError.value = null
  formError.value = null
  if (props.member) return
  candidates.value = null
  try {
    candidates.value = await $fetch<CrmTeamMemberCandidate[]>(
      `/api/crm/teams/${props.teamId}/members/candidates`,
    )
  } catch (error) {
    candidates.value = []
    formError.value = apiError(error)
  }
})

const options = computed(() =>
  (candidates.value ?? []).map((person) => ({
    value: person.userId,
    label: person.teams.length
      ? t('crm.team.members.optionWithTeams', {
          name: person.name,
          email: person.email,
          teams: person.teams.join(', '),
        })
      : t('crm.team.members.option', { name: person.name, email: person.email }),
  })),
)
const canSubmit = computed(() => Boolean(props.member) || Boolean(candidates.value?.length))

async function submit() {
  if (!canSubmit.value) return
  formError.value = null
  if (!props.member) {
    personError.value = form.userId ? null : t('crm.team.members.choose')
    if (personError.value) return
  }
  saving.value = true
  try {
    if (props.member) {
      await $fetch(`/api/crm/teams/${props.teamId}/members/${props.member.userId}`, {
        method: 'PATCH',
        body: { position: form.position },
      })
      toast.success(t('ui.saved'))
    } else {
      await $fetch(`/api/crm/teams/${props.teamId}/members`, {
        method: 'POST',
        body: { userId: form.userId, position: form.position },
      })
      const name = candidates.value?.find((person) => person.userId === form.userId)?.name ?? ''
      toast.success(t('crm.team.members.added', { name }))
    }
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
  <UiDialog
    v-model:open="open"
    :title="member ? t('crm.team.members.editTitle') : t('crm.team.members.addTitle')"
  >
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <UiLoader v-if="!member && candidates === null" />
    <UiAlert
      v-else-if="!member && !candidates?.length"
      variant="info"
      :title="t('crm.team.members.noCandidates.title')"
    >
      <p class="kern-body">{{ t('crm.team.members.noCandidates.text') }}</p>
    </UiAlert>
    <form v-else :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <p v-if="member" class="kern-body">
        <strong>{{ member.name }}</strong>
      </p>
      <template v-else>
        <UiSelect
          v-model="form.userId"
          :label="t('crm.team.members.person')"
          :hint="t('crm.team.members.personHint')"
          :options="options"
          :error="personError"
          :placeholder="t('crm.team.members.placeholder')"
          required
        />
        <p class="kern-body">{{ t('crm.team.members.access') }}</p>
      </template>
      <UiInput
        v-model="form.position"
        :label="t('crm.team.members.position')"
        :hint="t('crm.team.members.positionHint')"
        :maxlength="80"
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton v-if="canSubmit" type="submit" :form="formId" :loading="saving">{{
        t('ui.actions.save')
      }}</UiButton>
    </template>
  </UiDialog>
</template>
