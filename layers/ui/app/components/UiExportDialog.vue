<script setup lang="ts">
/**
 * Choose a format and download a list (J1). `href` is the export endpoint
 * with the list's filters; the dialog adds `format`. A list that is longer
 * than `limit` cannot be downloaded – the server refuses it as well.
 */
const open = defineModel<boolean>('open', { default: false })
const props = withDefaults(
  defineProps<{
    title: string
    href: string
    hint?: string
    /** Number of entries the file will contain, if the page knows it. */
    count?: number
    limit?: number
    formats?: readonly string[]
  }>(),
  { hint: undefined, count: undefined, limit: undefined, formats: () => ['xlsx', 'csv', 'json'] },
)

const { t } = useI18n()
const fmt = useFormat()
const toast = useToast()

const format = ref(props.formats[0] ?? 'xlsx')
watch(open, (isOpen) => {
  if (isOpen) format.value = props.formats[0] ?? 'xlsx'
})

const options = computed(() =>
  props.formats.map((value) => ({ value, label: t(`ui.export.formats.${value}`) })),
)
const tooLarge = computed(
  () => props.count !== undefined && props.limit !== undefined && props.count > props.limit,
)
const downloadHref = computed(() => {
  const [path, search = ''] = props.href.split('?')
  const query = new URLSearchParams(search)
  query.set('format', format.value)
  return `${path}?${query}`
})

function started() {
  open.value = false
  toast.success(t('ui.export.started'))
}
</script>

<template>
  <UiDialog v-model:open="open" :title="title">
    <div class="ui-form">
      <p v-if="hint" class="kern-body">{{ hint }}</p>
      <p v-if="count !== undefined" class="kern-body">
        {{ t('ui.export.count', { count: fmt.count(count) }) }}
      </p>
      <UiAlert v-if="tooLarge" variant="warning" :title="t('ui.export.tooLargeTitle')">
        <p class="kern-body">{{ t('ui.export.tooLarge', { limit: fmt.count(limit ?? 0) }) }}</p>
      </UiAlert>
      <template v-else>
        <p v-if="count === 0" class="kern-body ui-muted">{{ t('ui.export.empty') }}</p>
        <UiSelect v-model="format" :label="t('ui.export.format')" :options="options" required />
      </template>
    </div>
    <template #footer>
      <UiButton variant="secondary" @click="open = false">{{ t('ui.actions.cancel') }}</UiButton>
      <a
        v-if="!tooLarge"
        class="kern-btn kern-btn--primary"
        :href="downloadHref"
        download
        @click="started"
      >
        <UiIcon name="download" />
        <span class="kern-label">{{ t('ui.export.download') }}</span>
      </a>
    </template>
  </UiDialog>
</template>
