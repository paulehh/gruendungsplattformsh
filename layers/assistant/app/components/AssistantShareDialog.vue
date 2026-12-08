<script setup lang="ts">
import type { ShareAudience } from '#layers/assistant/shared/data-policy'
import { SHARE_AUDIENCES } from '#layers/assistant/shared/data-policy'

/**
 * Shares an own conversation read-only with the team or the advisory team
 * (H18). The share belongs to the conversation: later messages are shared
 * too. An audience that may not see all data used so far cannot be chosen.
 */
const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{
  conversationId: string
  teamName: string | null
  sharedWith: ShareAudience[]
  shareable: ShareAudience[]
}>()
const emit = defineEmits<{ saved: [sharedWith: ShareAudience[]] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { isAdvisoryTeam } = usePermissions()
const formId = useId()

const chosen = ref<Record<ShareAudience, boolean>>({ team: false, advisory: false })
const saving = ref(false)
const formError = ref<string | null>(null)

watch(open, (isOpen) => {
  if (!isOpen) return
  formError.value = null
  for (const audience of SHARE_AUDIENCES) {
    chosen.value[audience] = props.sharedWith.includes(audience)
  }
})

/** A current share can always be revoked; a new one needs a shareable conversation. */
const available = (audience: ShareAudience) =>
  props.sharedWith.includes(audience) || props.shareable.includes(audience)

function label(audience: ShareAudience): string {
  if (audience === 'advisory') return t('assistant.share.advisory.label')
  return t(
    isAdvisoryTeam.value ? 'assistant.share.team.labelAdvisory' : 'assistant.share.team.label',
    {
      team: props.teamName ?? '',
    },
  )
}

function hint(audience: ShareAudience): string {
  if (audience === 'team' && !props.teamName) return t('assistant.share.team.noTeam')
  if (!available(audience)) return t(`assistant.share.${audience}.notShareable`)
  if (audience === 'advisory') {
    return t(
      isAdvisoryTeam.value
        ? 'assistant.share.advisory.hintAdvisory'
        : 'assistant.share.advisory.hint',
    )
  }
  return t('assistant.share.team.hint')
}

async function submit() {
  saving.value = true
  formError.value = null
  try {
    const result = await $fetch<{ sharedWith: ShareAudience[] }>(
      `/api/assistant/conversations/${props.conversationId}/shares`,
      {
        method: 'PUT',
        body: { audiences: SHARE_AUDIENCES.filter((audience) => chosen.value[audience]) },
      },
    )
    emit('saved', result.sharedWith)
    toast.success(
      result.sharedWith.length ? t('assistant.share.saved') : t('assistant.share.revoked'),
    )
    open.value = false
  } catch (error) {
    formError.value = apiError(error)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="t('assistant.share.title')">
    <p class="kern-body">{{ t('assistant.share.lead') }}</p>
    <UiAlert v-if="formError" variant="danger" :title="formError" live="alert" />
    <form :id="formId" class="ui-form" novalidate @submit.prevent="submit">
      <fieldset class="kern-fieldset">
        <legend class="kern-label">{{ t('assistant.share.legend') }}</legend>
        <div class="kern-fieldset__body ui-stack ui-stack--sm">
          <UiCheckbox
            v-for="audience in SHARE_AUDIENCES"
            :key="audience"
            v-model="chosen[audience]"
            :label="label(audience)"
            :hint="hint(audience)"
            :disabled="!available(audience)"
          />
        </div>
      </fieldset>
      <p class="kern-body kern-body--small">{{ t('assistant.share.limits') }}</p>
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton type="submit" :form="formId" :loading="saving">{{ t('ui.actions.save') }}</UiButton>
    </template>
  </UiDialog>
</template>
