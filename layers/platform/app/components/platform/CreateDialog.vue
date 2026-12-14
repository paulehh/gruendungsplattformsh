<script setup lang="ts">
import type { Locale } from '#layers/core/shared/locale'
import type { OrganizationCreatedDto } from '#layers/platform/shared/schemas'
import { SLUG_PATTERN, slugify } from '#layers/platform/shared/schemas'

/** Creates an organization and invites its first admin (I8). */
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ created: [result: OrganizationCreatedDto, email: string] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()

const name = ref('')
const slug = ref('')
/** The slug follows the name until the operator edits it. */
const slugTouched = ref(false)
const adminEmail = ref('')
const { options: languageOptions } = useLanguage()
const localeOptions = languageOptions.map((option) => ({ value: option.code, label: option.name }))
const defaultLocale = ref<Locale>('de')
const submitted = ref(false)
const busy = ref(false)
const slugError = ref<string | null>(null)

watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = ''
  slug.value = ''
  slugTouched.value = false
  adminEmail.value = ''
  defaultLocale.value = 'de'
  submitted.value = false
  slugError.value = null
})
watch(name, (value) => {
  if (!slugTouched.value) slug.value = slugify(value)
})

const errors = computed(() => {
  if (!submitted.value) return { name: null, slug: slugError.value, email: null }
  return {
    name: name.value.trim().length >= 2 ? null : t('platform.createDialog.errors.name'),
    slug:
      slug.value.length >= 2 && SLUG_PATTERN.test(slug.value)
        ? slugError.value
        : t('platform.createDialog.errors.slug'),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.value.trim())
      ? null
      : t('platform.createDialog.errors.email'),
  }
})

async function submit() {
  submitted.value = true
  slugError.value = null
  if (errors.value.name || errors.value.slug || errors.value.email) return
  busy.value = true
  try {
    const result = await $fetch<OrganizationCreatedDto>('/api/platform/organizations', {
      method: 'POST',
      body: {
        name: name.value,
        slug: slug.value,
        adminEmail: adminEmail.value,
        defaultLocale: defaultLocale.value,
      },
    })
    toast.success(t('platform.createDialog.created', { name: result.organization.name }))
    open.value = false
    emit('created', result, adminEmail.value.trim().toLowerCase())
  } catch (caught) {
    if (apiErrorCode(caught) === 'organization_slug_taken') slugError.value = apiError(caught)
    else toast.error(apiError(caught))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UiDialog v-model:open="open" :title="t('platform.createDialog.title')">
    <form class="ui-form" novalidate @submit.prevent="submit">
      <p class="kern-body">{{ t('platform.createDialog.intro') }}</p>
      <UiInput
        v-model="name"
        :label="t('platform.createDialog.name')"
        :hint="t('platform.createDialog.nameHint')"
        :error="errors.name"
        autocomplete="off"
        required
      />
      <UiInput
        v-model="slug"
        :label="t('platform.createDialog.slug')"
        :hint="t('platform.createDialog.slugHint')"
        :error="errors.slug"
        autocomplete="off"
        :maxlength="48"
        required
        @input="slugTouched = true"
      />
      <UiInput
        v-model="adminEmail"
        type="email"
        :label="t('platform.createDialog.adminEmail')"
        :hint="t('platform.createDialog.adminEmailHint')"
        :error="errors.email"
        autocomplete="off"
        required
      />
      <UiSelect
        v-model="defaultLocale"
        :label="t('platform.createDialog.locale')"
        :hint="t('platform.createDialog.localeHint')"
        :options="localeOptions"
        required
      />
    </form>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <UiButton icon="add" :loading="busy" @click="submit">
        {{ t('platform.createDialog.submit') }}
      </UiButton>
    </template>
  </UiDialog>
</template>
