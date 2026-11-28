<script setup lang="ts">
import { DOCUMENT_ACCEPT, DOCUMENT_MAX_BYTES } from '#layers/ip/shared/rights'
import type { IpDocumentDto, IpRightDto } from '#layers/ip/shared/schemas'

/** Documents of a right: upload, download (always as a file) and delete. */
const props = defineProps<{ right: IpRightDto; editable: boolean }>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const fileId = useId()
const fileInput = ref<HTMLInputElement | null>(null)
const fileError = ref<string | null>(null)
const uploading = ref(false)

async function upload() {
  fileError.value = null
  const file = fileInput.value?.files?.[0]
  if (!file) {
    fileError.value = t('errors.ip_document_missing')
    return
  }
  if (file.size > DOCUMENT_MAX_BYTES) {
    fileError.value = t('errors.ip_document_too_large')
    return
  }
  uploading.value = true
  try {
    const body = new FormData()
    body.append('file', file)
    await $fetch(`/api/ip/rights/${props.right.id}/documents`, { method: 'POST', body })
    if (fileInput.value) fileInput.value.value = ''
    toast.success(t('ip.documents.uploaded'))
    emit('changed')
  } catch (error) {
    fileError.value = apiError(error)
  } finally {
    uploading.value = false
  }
}

async function remove(document: IpDocumentDto) {
  if (!window.confirm(t('ip.documents.deleteConfirm', { name: document.name }))) return
  try {
    await $fetch(`/api/ip/documents/${document.id}`, { method: 'DELETE' })
    toast.success(t('ip.documents.deleted'))
    emit('changed')
  } catch (error) {
    toast.error(apiError(error))
  }
}

function meta(document: IpDocumentDto): string {
  const size = format.fileSize(document.sizeBytes)
  const date = format.date(document.uploadedAt)
  return document.uploadedByName
    ? t('ip.documents.metaBy', { size, date, name: document.uploadedByName })
    : t('ip.documents.meta', { size, date })
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <form v-if="editable" class="ip-upload" novalidate @submit.prevent="upload">
      <div class="kern-form-input" :class="{ 'kern-form-input--error': fileError }">
        <label class="kern-label" :for="fileId">{{ t('ip.documents.file') }}</label>
        <div :id="`${fileId}-hint`" class="kern-hint">{{ t('ip.documents.lead') }}</div>
        <input
          :id="fileId"
          ref="fileInput"
          class="kern-form-input__input"
          :class="{ 'kern-form-input__input--error': fileError }"
          type="file"
          :accept="DOCUMENT_ACCEPT.join(',')"
          :aria-invalid="fileError ? 'true' : undefined"
          :aria-describedby="fileError ? `${fileId}-hint ${fileId}-error` : `${fileId}-hint`"
        />
        <p v-if="fileError" :id="`${fileId}-error`" class="kern-error" role="alert">
          <span class="kern-icon kern-icon--danger kern-icon--small" aria-hidden="true" />
          <span class="kern-body">{{ fileError }}</span>
        </p>
      </div>
      <div>
        <UiButton type="submit" variant="secondary" icon="upload" :loading="uploading">
          {{ t('ip.documents.upload') }}
        </UiButton>
      </div>
    </form>

    <p v-if="right.documents.length === 0" class="kern-body ui-muted">
      {{ t('ip.documents.empty') }}
    </p>
    <ul v-else class="ui-plain-list ui-stack ui-divided" :aria-label="t('ip.documents.listLabel')">
      <li v-for="document in right.documents" :key="document.id" class="ip-document">
        <UiIcon name="description" class="ip-document__icon" />
        <div class="ip-document__main">
          <p class="kern-body ip-document__name">{{ document.name }}</p>
          <p class="kern-body kern-body--small ui-muted">{{ meta(document) }}</p>
        </div>
        <div class="ui-row ip-document__actions">
          <a
            :href="`/api/ip/documents/${document.id}`"
            class="kern-btn kern-btn--tertiary kern-btn--small"
            :aria-label="t('ip.documents.downloadLabel', { name: document.name })"
            download
          >
            <UiIcon name="download" />
            <span class="kern-label">{{ t('ip.documents.download') }}</span>
          </a>
          <UiButton
            v-if="editable"
            variant="tertiary"
            size="small"
            icon="delete"
            :aria-label="t('ip.documents.deleteLabel', { name: document.name })"
            @click="remove(document)"
          >
            {{ t('ip.documents.delete') }}
          </UiButton>
        </div>
      </li>
    </ul>
  </div>
</template>
