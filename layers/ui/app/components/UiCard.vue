<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string
    preline?: string
    subline?: string
    /** Heading level of the title (document outline). */
    level?: 2 | 3 | 4
    as?: 'article' | 'section' | 'div'
    flush?: boolean
  }>(),
  { title: undefined, preline: undefined, subline: undefined, level: 2, as: 'section' },
)
</script>

<template>
  <component :is="as" class="kern-card ui-card" :class="{ 'ui-card--flush': flush }">
    <div class="kern-card__container">
      <header v-if="title || $slots.header" class="kern-card__header ui-card__header">
        <div>
          <p v-if="preline" class="kern-preline">{{ preline }}</p>
          <component :is="`h${level}`" v-if="title" class="kern-title">{{ title }}</component>
          <p v-if="subline" class="kern-subline">{{ subline }}</p>
        </div>
        <div v-if="$slots.header" class="ui-card__actions"><slot name="header" /></div>
      </header>
      <div class="kern-card__body ui-card__body">
        <slot />
      </div>
      <footer v-if="$slots.footer" class="kern-card__footer">
        <slot name="footer" />
      </footer>
    </div>
  </component>
</template>
