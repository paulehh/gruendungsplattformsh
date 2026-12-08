<script setup lang="ts">
/**
 * Accessible tabs (WAI-ARIA tabs pattern): arrow keys move between tabs,
 * Home/End jump, the active tab is the only one in the tab order.
 */
const active = defineModel<string>({ required: true })
const props = defineProps<{
  tabs: ReadonlyArray<{ id: string; label: string }>
  label: string
}>()

const baseId = useId()
const buttons = ref<HTMLButtonElement[]>([])

function onKeydown(event: KeyboardEvent, index: number) {
  const last = props.tabs.length - 1
  let next: number | null = null
  if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
  else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = last
  if (next === null) return
  event.preventDefault()
  active.value = props.tabs[next]!.id
  buttons.value[next]?.focus()
}

// On narrow screens the tab list scrolls sideways: keep the active tab in view.
function revealActive() {
  const index = props.tabs.findIndex((tab) => tab.id === active.value)
  const button = buttons.value[index]
  const list = button?.parentElement
  if (!button || !list || list.scrollWidth <= list.clientWidth) return
  // Scroll only the list, never the page. The scrolling list is positioned,
  // so `offsetLeft` is relative to it. Centered, the cut-off neighbours show
  // that there are more tabs.
  list.scrollLeft = button.offsetLeft - (list.clientWidth - button.offsetWidth) / 2
}
onMounted(revealActive)
watch(active, () => nextTick(revealActive))
</script>

<template>
  <div class="ui-tabs">
    <div class="ui-tabs__list" role="tablist" :aria-label="label">
      <button
        v-for="(tab, index) in tabs"
        :id="`${baseId}-tab-${tab.id}`"
        :key="tab.id"
        ref="buttons"
        type="button"
        role="tab"
        class="ui-tabs__tab"
        :aria-selected="active === tab.id"
        :aria-controls="`${baseId}-panel`"
        :tabindex="active === tab.id ? 0 : -1"
        @click="active = tab.id"
        @keydown="onKeydown($event, index)"
      >
        {{ tab.label }}
      </button>
    </div>
    <div
      :id="`${baseId}-panel`"
      role="tabpanel"
      class="ui-tabs__panel"
      tabindex="0"
      :aria-labelledby="`${baseId}-tab-${active}`"
    >
      <slot :active="active" />
    </div>
  </div>
</template>
