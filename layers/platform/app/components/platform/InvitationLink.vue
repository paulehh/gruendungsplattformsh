<script setup lang="ts">
/**
 * Result of inviting an admin (I8): whether the e-mail went out, and the
 * link to pass on manually – shown only now, like in the member admin.
 */
const props = defineProps<{ email: string; link: string; mailSent: boolean }>()

const { t } = useI18n()
const toast = useToast()
const linkId = useId()

async function copy() {
  try {
    await navigator.clipboard.writeText(props.link)
    toast.success(t('platform.invitation.copied'))
  } catch {
    toast.error(t('platform.invitation.copyFailed'))
  }
}
</script>

<template>
  <UiAlert variant="success" :title="t('platform.invitation.title')" live="status">
    <div class="ui-stack">
      <p class="kern-body">
        {{
          mailSent
            ? t('platform.invitation.mailSent', { email })
            : t('platform.invitation.mailNotSent', { email })
        }}
      </p>
      <div class="platform-link">
        <div class="kern-form-input">
          <label class="kern-label" :for="linkId">{{ t('platform.invitation.linkLabel') }}</label>
          <div :id="`${linkId}-hint`" class="kern-hint">
            {{ t('platform.invitation.linkHint') }}
          </div>
          <input
            :id="linkId"
            class="kern-form-input__input"
            type="text"
            readonly
            :value="link"
            :aria-describedby="`${linkId}-hint`"
            @focus="($event.target as HTMLInputElement).select()"
          />
        </div>
        <UiButton variant="secondary" icon="content-copy" @click="copy">
          {{ t('platform.invitation.copy') }}
        </UiButton>
      </div>
    </div>
  </UiAlert>
</template>
