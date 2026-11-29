<script setup lang="ts">
import { encode } from 'uqr'

/**
 * QR code as plain SVG, generated in the browser (no external service, no
 * inline styles). QR codes are not accessible on their own – always offer
 * the same content as text next to it.
 */
const props = defineProps<{ value: string; label: string }>()

const qr = computed(() => {
  const { data, size } = encode(props.value, { ecc: 'M', border: 2 })
  let path = ''
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`
    }),
  )
  return { size, path }
})
</script>

<template>
  <svg
    class="ui-qr"
    :viewBox="`0 0 ${qr.size} ${qr.size}`"
    role="img"
    :aria-label="label"
    shape-rendering="crispEdges"
  >
    <rect :width="qr.size" :height="qr.size" fill="#fff" />
    <path :d="qr.path" fill="#000" />
  </svg>
</template>
