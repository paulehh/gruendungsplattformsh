<script setup lang="ts">
import { LOGO_MAX_BYTES, LOGO_MIME_TYPES } from '#layers/admin/shared/images'
import type { BrandingDto } from '#layers/admin/shared/schemas'
import { checkPrimaryColor, isHexColor, MIN_TEXT_CONTRAST } from '#layers/core/shared/color'
import type { Locale } from '#layers/core/shared/locale'
import { DEFAULT_PRIMARY_COLOR } from '#layers/core/shared/theme'

definePageMeta({ module: 'admin', access: 'admin.branding.manage' })

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const { session, refresh: refreshSession } = useSession()
useHead({ title: () => t('admin.branding.title') })

const { data: branding, refresh } = await useFetch<BrandingDto>('/api/admin/branding')

const form = reactive({
  useDefault: !branding.value?.primaryColor,
  primaryColor: branding.value?.primaryColor ?? DEFAULT_PRIMARY_COLOR,
  imprint: branding.value?.imprint ?? '',
  privacyPolicy: branding.value?.privacyPolicy ?? '',
})

// --- color ------------------------------------------------------------------
const color = computed(() =>
  form.useDefault ? DEFAULT_PRIMARY_COLOR : form.primaryColor.trim().toLowerCase(),
)
const syntaxOk = computed(() => isHexColor(color.value))
const check = computed(() => checkPrimaryColor(color.value))
const colorError = computed(() => {
  if (form.useDefault) return null
  if (!syntaxOk.value) return t('admin.branding.color.invalid')
  if (!check.value.valid) return t('admin.branding.color.tooLight')
  return null
})
/** Safe value for the native picker and the preview (they need a valid hex). */
const pickerValue = computed({
  get: () => (syntaxOk.value ? color.value : DEFAULT_PRIMARY_COLOR),
  set: (value: string) => {
    form.primaryColor = value
  },
})
const format = useFormat()
const pickerId = useId()
const ratio = (value: number) => format.decimal(value)

// --- save -------------------------------------------------------------------
const saving = ref(false)
const saveError = ref<string | null>(null)

async function save() {
  saveError.value = null
  if (colorError.value) {
    saveError.value = colorError.value
    return
  }
  saving.value = true
  try {
    await $fetch('/api/admin/branding', {
      method: 'PUT',
      body: {
        primaryColor: form.useDefault ? null : color.value,
        imprint: form.imprint,
        privacyPolicy: form.privacyPolicy,
      },
    })
    // The session carries the branding version: refreshing it swaps the theme
    // stylesheet URL, so the new color applies without a reload.
    await Promise.all([refresh(), refreshSession()])
    toast.success(t('admin.branding.saved'))
  } catch (error) {
    saveError.value = apiError(error)
  } finally {
    saving.value = false
  }
}

// --- default language (M7) --------------------------------------------------
const { options: languageOptions, apply: applyLanguage } = useLanguage()
const localeOptions = languageOptions.map((option) => ({ value: option.code, label: option.name }))
const defaultLocale = ref<Locale>(session.value?.organization.defaultLocale ?? 'de')
const savingLocale = ref(false)

async function saveLocale() {
  savingLocale.value = true
  try {
    await $fetch('/api/admin/branding/locale', {
      method: 'PUT',
      body: { locale: defaultLocale.value },
    })
    // Members without an own choice – possibly the admin – switch with the session.
    const updated = await refreshSession()
    if (updated) await applyLanguage(updated.locale)
    toast.success(t('admin.branding.language.saved'))
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    savingLocale.value = false
  }
}

// --- logo -------------------------------------------------------------------
const fileInput = ref<HTMLInputElement | null>(null)
const fileId = useId()
const logoError = ref<string | null>(null)
const uploading = ref(false)
const logoUrl = computed(() =>
  branding.value?.hasLogo ? `/api/branding/logo?v=${branding.value.version}` : null,
)

async function uploadLogo() {
  logoError.value = null
  const file = fileInput.value?.files?.[0]
  if (!file) {
    logoError.value = t('admin.branding.logo.errors.missing')
    return
  }
  if (!(LOGO_MIME_TYPES as readonly string[]).includes(file.type)) {
    logoError.value = t('admin.branding.logo.errors.invalidType')
    return
  }
  if (file.size > LOGO_MAX_BYTES) {
    logoError.value = t('admin.branding.logo.errors.tooLarge')
    return
  }
  uploading.value = true
  try {
    const body = new FormData()
    body.append('logo', file)
    await $fetch('/api/admin/branding/logo', { method: 'POST', body })
    if (fileInput.value) fileInput.value.value = ''
    await Promise.all([refresh(), refreshSession()])
    toast.success(t('admin.branding.logo.uploaded'))
  } catch (error) {
    logoError.value = apiError(error)
  } finally {
    uploading.value = false
  }
}

async function removeLogo() {
  if (!window.confirm(t('admin.branding.logo.confirmRemove'))) return
  try {
    await $fetch('/api/admin/branding/logo', { method: 'DELETE' })
    await Promise.all([refresh(), refreshSession()])
    toast.success(t('admin.branding.logo.removed'))
  } catch (error) {
    toast.error(apiError(error))
  }
}
</script>

<template>
  <UiPageHeader :title="t('admin.branding.title')" :lead="t('admin.branding.lead')" />

  <UiCard :title="t('admin.branding.logo.heading')" :subline="t('admin.branding.logo.text')">
    <div class="admin-logo">
      <img
        v-if="logoUrl"
        :src="logoUrl"
        :alt="t('admin.branding.logo.current', { organization: session?.organization.name ?? '' })"
        class="admin-logo__image"
      />
      <p v-else class="kern-body ui-muted">{{ t('admin.branding.logo.none') }}</p>
      <UiButton v-if="logoUrl" variant="secondary" size="small" icon="delete" @click="removeLogo">
        {{ t('admin.branding.logo.remove') }}
      </UiButton>
    </div>
    <form class="ui-form" novalidate @submit.prevent="uploadLogo">
      <div class="kern-form-input" :class="{ 'kern-form-input--error': logoError }">
        <label class="kern-label" :for="fileId">{{ t('admin.branding.logo.file') }}</label>
        <div :id="`${fileId}-hint`" class="kern-hint">{{ t('admin.branding.logo.fileHint') }}</div>
        <input
          :id="fileId"
          ref="fileInput"
          class="kern-form-input__input"
          :class="{ 'kern-form-input__input--error': logoError }"
          type="file"
          :accept="LOGO_MIME_TYPES.join(',')"
          :aria-invalid="logoError ? 'true' : undefined"
          :aria-describedby="logoError ? `${fileId}-hint ${fileId}-error` : `${fileId}-hint`"
        />
        <p v-if="logoError" :id="`${fileId}-error`" class="kern-error" role="alert">
          <span class="kern-icon kern-icon--danger kern-icon--small" aria-hidden="true" />
          <span class="kern-body">{{ logoError }}</span>
        </p>
      </div>
      <div>
        <UiButton type="submit" variant="secondary" icon="upload" :loading="uploading">
          {{ t('admin.branding.logo.upload') }}
        </UiButton>
      </div>
    </form>
  </UiCard>

  <UiCard
    :title="t('admin.branding.language.heading')"
    :subline="t('admin.branding.language.text')"
  >
    <form class="ui-form" novalidate @submit.prevent="saveLocale">
      <UiSelect
        v-model="defaultLocale"
        :label="t('admin.branding.language.label')"
        :options="localeOptions"
        required
      />
      <div>
        <UiButton type="submit" :loading="savingLocale">{{
          t('admin.branding.language.save')
        }}</UiButton>
      </div>
    </form>
  </UiCard>

  <form class="ui-stack ui-stack--lg" novalidate @submit.prevent="save">
    <UiCard :title="t('admin.branding.color.heading')" :subline="t('admin.branding.color.text')">
      <UiCheckbox v-model="form.useDefault" :label="t('admin.branding.color.useDefault')" />
      <div class="admin-color">
        <div class="admin-color__inputs">
          <UiInput
            v-model="form.primaryColor"
            :label="t('admin.branding.color.hex')"
            :hint="t('admin.branding.color.hexHint')"
            :error="colorError"
            :disabled="form.useDefault"
            :maxlength="7"
            autocomplete="off"
            required
          />
          <div class="admin-color__picker">
            <label class="kern-label" :for="pickerId">{{ t('admin.branding.color.picker') }}</label>
            <input :id="pickerId" v-model="pickerValue" type="color" :disabled="form.useDefault" />
          </div>
          <div class="admin-contrast" aria-live="polite">
            <template v-if="syntaxOk">
              <p class="kern-body">
                {{
                  t('admin.branding.color.contrastOnWhite', {
                    ratio: ratio(check.contrastOnWhite),
                    min: ratio(MIN_TEXT_CONTRAST),
                  })
                }}
              </p>
              <p class="kern-body kern-body--small ui-muted">
                {{
                  t('admin.branding.color.contrastOnColor', { ratio: ratio(check.contrastOnColor) })
                }}
              </p>
              <p>
                <UiBadge :variant="check.valid ? 'success' : 'danger'" :small="false">
                  {{
                    check.valid
                      ? t('admin.branding.color.passed')
                      : t('admin.branding.color.failed')
                  }}
                </UiBadge>
              </p>
            </template>
          </div>
        </div>
        <div class="ui-stack ui-stack--sm">
          <h3 class="kern-label">{{ t('admin.branding.color.previewHeading') }}</h3>
          <!-- Colors are SVG attributes, not inline styles (strict CSP). -->
          <svg
            class="admin-preview"
            viewBox="0 0 320 130"
            role="img"
            :aria-label="t('admin.branding.color.previewLabel')"
          >
            <rect x="0" y="0" width="320" height="130" fill="#ffffff" />
            <rect x="0" y="0" width="320" height="6" :fill="pickerValue" />
            <rect x="20" y="30" width="160" height="44" rx="4" :fill="pickerValue" />
            <text
              x="100"
              y="58"
              text-anchor="middle"
              font-size="16"
              font-weight="600"
              :fill="check.onColor"
            >
              {{ t('admin.branding.color.previewButton') }}
            </text>
            <text x="20" y="108" font-size="16" text-decoration="underline" :fill="pickerValue">
              {{ t('admin.branding.color.previewLink') }}
            </text>
          </svg>
        </div>
      </div>
    </UiCard>

    <UiCard :title="t('admin.branding.legal.heading')" :subline="t('admin.branding.legal.text')">
      <UiTextarea
        v-model="form.imprint"
        :label="t('admin.branding.legal.imprint')"
        :rows="10"
        :maxlength="20000"
      />
      <details class="kern-details">
        <summary class="kern-details__header">
          <span class="kern-title">
            {{ t('admin.branding.legal.preview', { name: t('admin.branding.legal.imprint') }) }}
          </span>
        </summary>
        <div class="kern-details__body">
          <UiMarkdown v-if="form.imprint.trim()" :source="form.imprint" />
          <p v-else class="kern-body ui-muted">{{ t('admin.branding.legal.previewEmpty') }}</p>
        </div>
      </details>
      <UiTextarea
        v-model="form.privacyPolicy"
        :label="t('admin.branding.legal.privacy')"
        :rows="10"
        :maxlength="50000"
      />
      <details class="kern-details">
        <summary class="kern-details__header">
          <span class="kern-title">
            {{ t('admin.branding.legal.preview', { name: t('admin.branding.legal.privacy') }) }}
          </span>
        </summary>
        <div class="kern-details__body">
          <UiMarkdown v-if="form.privacyPolicy.trim()" :source="form.privacyPolicy" />
          <p v-else class="kern-body ui-muted">{{ t('admin.branding.legal.previewEmpty') }}</p>
        </div>
      </details>
    </UiCard>

    <UiAlert v-if="saveError" variant="danger" :title="saveError" live="alert" />
    <div>
      <UiButton type="submit" icon="save" :loading="saving">{{
        t('admin.branding.save')
      }}</UiButton>
    </div>
  </form>
</template>
