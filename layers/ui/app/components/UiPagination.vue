<script setup lang="ts">
const page = defineModel<number>('page', { required: true })
const props = defineProps<{ pageSize: number; total: number }>()
const pageCount = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
const from = computed(() => (props.total === 0 ? 0 : (page.value - 1) * props.pageSize + 1))
const to = computed(() => Math.min(props.total, page.value * props.pageSize))
</script>

<template>
  <nav class="ui-pagination" :aria-label="$t('ui.pagination.label')">
    <p class="kern-body kern-body--small kern-body--muted" aria-live="polite">
      {{ $t('ui.pagination.range', { from, to, total }) }}
    </p>
    <div class="ui-pagination__buttons">
      <UiButton
        variant="secondary"
        size="small"
        icon="chevron-left"
        :disabled="page <= 1"
        @click="page--"
      >
        {{ $t('ui.pagination.previous') }}
      </UiButton>
      <span class="kern-body kern-body--small">{{
        $t('ui.pagination.page', { page, pageCount })
      }}</span>
      <UiButton
        variant="secondary"
        size="small"
        icon-right="chevron-right"
        :disabled="page >= pageCount"
        @click="page++"
      >
        {{ $t('ui.pagination.next') }}
      </UiButton>
    </div>
  </nav>
</template>
