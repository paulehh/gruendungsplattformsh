<script setup lang="ts">
/**
 * Radar chart for a small number of axes and at most two series.
 * Pure SVG: themable through CSS tokens, rendered on the server, no library.
 *
 * Accessibility: the chart is an image with a generated text alternative;
 * series differ by color AND line style AND marker shape. Always pair it with
 * a legend and a textual/table view of the same values.
 */
export interface RadarSeries {
  id: string
  label: string
  values: Array<number | null>
  /** 1 = solid line with round markers, 2 = dashed line with diamond markers. */
  variant: 1 | 2
}

const props = withDefaults(
  defineProps<{
    axes: Array<{ id: string; label: string }>
    series: RadarSeries[]
    max: number
    /** Accessible name of the chart. */
    title: string
    /** Ring values that get a number label. */
    ringLabels?: number[]
  }>(),
  { ringLabels: () => [3, 6, 9] },
)

const WIDTH = 440
const HEIGHT = 372
const CX = WIDTH / 2
const CY = HEIGHT / 2 + 2
const RADIUS = 124

const titleId = useId()
const descId = useId()
const active = ref<number | null>(null)

function angle(index: number) {
  return ((-90 + (index * 360) / props.axes.length) * Math.PI) / 180
}
function point(value: number, index: number, radius = RADIUS) {
  const r = (value / props.max) * radius
  return { x: CX + r * Math.cos(angle(index)), y: CY + r * Math.sin(angle(index)) }
}
const fmt = (n: number) => n.toFixed(1)
const polygon = (values: number[]) =>
  values
    .map((value, index) => `${fmt(point(value, index).x)},${fmt(point(value, index).y)}`)
    .join(' ')

const rings = computed(() =>
  Array.from({ length: props.max }, (_, i) => i + 1).map((value) => ({
    value,
    points: polygon(props.axes.map(() => value)),
    labelled: props.ringLabels.includes(value),
  })),
)

const axisLines = computed(() =>
  props.axes.map((axis, index) => {
    const end = point(props.max, index)
    const label = point(props.max, index, RADIUS + 16)
    const cos = Math.cos(angle(index))
    const sin = Math.sin(angle(index))
    return {
      ...axis,
      x2: fmt(end.x),
      y2: fmt(end.y),
      labelX: fmt(label.x),
      labelY: fmt(label.y),
      anchor: Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end',
      baseline: sin < -0.5 ? 'auto' : sin > 0.5 ? 'hanging' : 'middle',
    }
  }),
)

const shapes = computed(() =>
  props.series.map((entry) => {
    const complete =
      entry.values.length === props.axes.length && entry.values.every((value) => value !== null)
    return {
      ...entry,
      polygon: complete ? polygon(entry.values as number[]) : null,
      markers: entry.values.flatMap((value, index) =>
        value === null
          ? []
          : [{ index, value, x: fmt(point(value, index).x), y: fmt(point(value, index).y) }],
      ),
    }
  }),
)

/** Invisible wedge per axis: a generous hover target for the value tooltip. */
const sectors = computed(() => {
  const half = Math.PI / props.axes.length
  const outer = RADIUS + 44
  return props.axes.map((_, index) => {
    const a = angle(index)
    const x1 = CX + outer * Math.cos(a - half)
    const y1 = CY + outer * Math.sin(a - half)
    const x2 = CX + outer * Math.cos(a + half)
    const y2 = CY + outer * Math.sin(a + half)
    return `M${CX},${CY} L${fmt(x1)},${fmt(y1)} A${outer},${outer} 0 0 1 ${fmt(x2)},${fmt(y2)} Z`
  })
})

const tooltip = computed(() => {
  if (active.value === null) return null
  const index = active.value
  const rows = props.series.map((entry) => ({
    label: entry.label,
    variant: entry.variant,
    value: entry.values[index] ?? null,
  }))
  const width = 196
  const height = 30 + rows.length * 20
  const anchor = point(props.max, index, RADIUS * 0.62)
  return {
    title: props.axes[index]!.label,
    rows,
    width,
    height,
    x: fmt(Math.min(Math.max(anchor.x - width / 2, 4), WIDTH - width - 4)),
    y: fmt(Math.min(Math.max(anchor.y - height / 2, 4), HEIGHT - height - 4)),
  }
})

const description = computed(() =>
  props.axes
    .map((axis, index) => {
      const values = props.series
        .map((entry) => `${entry.label} ${entry.values[index] ?? '–'}`)
        .join(', ')
      return `${axis.label}: ${values}`
    })
    .join('; '),
)
</script>

<template>
  <svg
    class="ui-chart ui-radar"
    :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
    role="img"
    :aria-labelledby="`${titleId} ${descId}`"
    @pointerleave="active = null"
  >
    <title :id="titleId">{{ title }}</title>
    <desc :id="descId">{{ description }}</desc>

    <g aria-hidden="true">
      <polygon
        v-for="ring in rings"
        :key="ring.value"
        class="ui-chart__grid"
        :class="{ 'ui-chart__grid--strong': ring.labelled }"
        :points="ring.points"
      />
      <line
        v-for="axis in axisLines"
        :key="axis.id"
        class="ui-chart__grid"
        :x1="CX"
        :y1="CY"
        :x2="axis.x2"
        :y2="axis.y2"
      />
      <text
        v-for="ring in rings.filter((entry) => entry.labelled)"
        :key="`label-${ring.value}`"
        class="ui-chart__tick"
        :x="CX + 5"
        :y="CY - (ring.value / max) * RADIUS + 14"
      >
        {{ ring.value }}
      </text>
      <text
        v-for="axis in axisLines"
        :key="`axis-${axis.id}`"
        class="ui-chart__label"
        :x="axis.labelX"
        :y="axis.labelY"
        :text-anchor="axis.anchor"
        :dominant-baseline="axis.baseline"
      >
        {{ axis.label }}
      </text>

      <g
        v-for="shape in shapes"
        :key="shape.id"
        :class="`ui-chart__series ui-chart__series--${shape.variant}`"
      >
        <polygon v-if="shape.polygon" class="ui-chart__area" :points="shape.polygon" />
        <template v-for="marker in shape.markers" :key="marker.index">
          <!-- The round marker is larger than the diamond so both stay visible when values coincide. -->
          <circle
            v-if="shape.variant === 1"
            class="ui-chart__marker"
            :cx="marker.x"
            :cy="marker.y"
            r="7"
          />
          <rect
            v-else
            class="ui-chart__marker"
            :x="Number(marker.x) - 4"
            :y="Number(marker.y) - 4"
            width="8"
            height="8"
            :transform="`rotate(45 ${marker.x} ${marker.y})`"
          />
        </template>
      </g>

      <path
        v-for="(sector, index) in sectors"
        :key="`sector-${index}`"
        class="ui-chart__hit"
        :d="sector"
        @pointerenter="active = index"
      />

      <g
        v-if="tooltip"
        class="ui-chart__tooltip"
        :transform="`translate(${tooltip.x} ${tooltip.y})`"
      >
        <rect :width="tooltip.width" :height="tooltip.height" rx="4" />
        <text class="ui-chart__tooltip-title" x="12" y="20">{{ tooltip.title }}</text>
        <g
          v-for="(row, index) in tooltip.rows"
          :key="row.label"
          :transform="`translate(12 ${38 + index * 20})`"
        >
          <g :class="`ui-chart__series ui-chart__series--${row.variant}`">
            <circle v-if="row.variant === 1" class="ui-chart__marker" cx="5" cy="-4" r="5" />
            <rect
              v-else
              class="ui-chart__marker"
              x="1"
              y="-8"
              width="8"
              height="8"
              transform="rotate(45 5 -4)"
            />
          </g>
          <text class="ui-chart__tooltip-text" x="18" y="0">{{ row.label }}</text>
          <text class="ui-chart__tooltip-value" :x="tooltip.width - 24" y="0" text-anchor="end">
            {{ row.value ?? '–' }}
          </text>
        </g>
      </g>
    </g>
  </svg>
</template>
