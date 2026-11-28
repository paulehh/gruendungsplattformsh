<script setup lang="ts">
/** Legend for the two assessment series: color + line style + marker shape. */
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
</script>

<template>
  <ul class="rd-legend" :class="{ 'rd-legend--compact': compact }">
    <li>
      <svg class="rd-legend__swatch" viewBox="0 0 36 14" aria-hidden="true">
        <g class="ui-chart__series ui-chart__series--1">
          <line class="ui-chart__line" x1="1" y1="7" x2="35" y2="7" />
          <circle class="ui-chart__marker" cx="18" cy="7" r="5" />
        </g>
      </svg>
      {{ $t('readiness.kind.self') }}
    </li>
    <li>
      <svg class="rd-legend__swatch" viewBox="0 0 36 14" aria-hidden="true">
        <g class="ui-chart__series ui-chart__series--2">
          <line class="ui-chart__line" x1="1" y1="7" x2="35" y2="7" />
          <rect
            class="ui-chart__marker"
            x="14"
            y="3"
            width="8"
            height="8"
            transform="rotate(45 18 7)"
          />
        </g>
      </svg>
      {{ $t('readiness.kind.external') }}
    </li>
  </ul>
</template>
