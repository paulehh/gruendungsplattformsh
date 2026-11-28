<script setup lang="ts">
/**
 * Modal dialog on top of the native <dialog>: focus trap, Escape and focus
 * return come from the browser.
 */
const open = defineModel<boolean>('open', { default: false })
defineProps<{ title: string; wide?: boolean }>()

const dialog = ref<HTMLDialogElement | null>(null)
const titleId = useId()

watch(
  [open, dialog],
  ([isOpen, element]) => {
    if (!element) return
    if (isOpen && !element.open) element.showModal()
    if (!isOpen && element.open) element.close()
  },
  { flush: 'post' },
)

function onBackdropClick(event: MouseEvent) {
  if (event.target === dialog.value) open.value = false
}
</script>

<template>
  <dialog
    ref="dialog"
    class="kern-dialog ui-dialog"
    :class="{ 'ui-dialog--wide': wide }"
    :aria-labelledby="titleId"
    @close="open = false"
    @click="onBackdropClick"
  >
    <header class="kern-dialog__header">
      <h2 :id="titleId" class="kern-title kern-title--large">{{ title }}</h2>
      <UiButton variant="tertiary" icon="close" icon-only @click="open = false">
        {{ $t('ui.dialog.close') }}
      </UiButton>
    </header>
    <section class="kern-dialog__body">
      <slot />
    </section>
    <footer v-if="$slots.footer" class="kern-dialog__footer">
      <slot name="footer" />
    </footer>
  </dialog>
</template>
