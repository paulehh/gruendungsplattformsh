<script setup lang="ts">
/**
 * Line chart for up to three series over the same x positions (e.g. months).
 * Pure SVG, rendered on the server, themable through CSS tokens; no library.
 *
 * Accessibility: series differ by color AND line style AND marker shape and
 * carry a direct label at their end. The chart has a text alternative; a
 * crosshair shows all values of one position on hover, and the arrow keys
 * move it when the chart has focus (announced in a live region). Always pair
 * it with a legend and a table view of the same values.
 */
export interface LineSeries {
  id: string
  label: string
  values: number[]
  /** 1 = solid + circles, 2 = dashed + diamonds, 3 = dotted + triangles. */
  variant: 1 | 2 | 3
}

const props = withDefaults(
  defineProps<{
    series: LineSeries[]
    /** Label of every x position, e.g. "Apr. 2027". */
    xLabels: string[]
    /** Accessible name of the chart. */
    title: string
    /** Text alternative: what the chart shows, in a sentence or two. */
    description: string
    formatValue: (value: number) => string
    /** Shorter format for the axis; defaults to `formatValue`. */
    formatTick?: (value: number) => string
    /** Label every n-th x position and put a marker there. */
    tickEvery?: number
  }>(),
  { formatTick: undefined, tickEvery: 12 },
)

const { t } = useI18n()

const WIDTH = 760
const HEIGHT = 340
const LEFT = 88
const RIGHT = 132
const TOP = 16
const BOTTOM = 36
const PLOT_W = WIDTH - LEFT - RIGHT
const PLOT_H = HEIGHT - TOP - BOTTOM

const titleId = useId()
const descId = useId()
const active = ref<number | null>(null)
const announcement = ref('')

const count = computed(() => props.xLabels.length)

/** A "nice" step (1, 2, 2.5 or 5 × 10^n) for about five grid lines. */
function niceStep(range: number): number {
  if (range <= 0) return 1
  const raw = range / 5
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const factor = [1, 2, 2.5, 5, 10].find((f) => f * magnitude >= raw) ?? 10
  return factor * magnitude
}

const scale = computed(() => {
  const all = props.series.flatMap((entry) => entry.values)
  const min = Math.min(0, ...all)
  const max = Math.max(0, ...all)
  const step = niceStep(max - min)
  const low = Math.floor(min / step) * step
  const high = Math.max(Math.ceil(max / step) * step, low + step)
  const ticks: number[] = []
  for (let value = low; value <= high + step / 2; value += step) ticks.push(value)
  return { low, high, ticks }
})

const x = (index: number) =>
  count.value <= 1 ? LEFT + PLOT_W / 2 : LEFT + (index * PLOT_W) / (count.value - 1)
const y = (value: number) =>
  TOP + ((scale.value.high - value) * PLOT_H) / (scale.value.high - scale.value.low)
const fmt = (n: number) => n.toFixed(1)
const tick = (value: number) => (props.formatTick ?? props.formatValue)(value)

const xTicks = computed(() =>
  props.xLabels.flatMap((label, index) =>
    index % props.tickEvery === 0 ? [{ index, label, x: fmt(x(index)) }] : [],
  ),
)

const lines = computed(() =>
  props.series.map((entry) => ({
    ...entry,
    path: entry.values
      .map((value, index) => `${index ? 'L' : 'M'}${fmt(x(index))},${fmt(y(value))}`)
      .join(' '),
    markers: entry.values.flatMap((value, index) =>
      index % props.tickEvery === props.tickEvery - 1 || index === entry.values.length - 1
        ? [{ index, cx: x(index), cy: y(value) }]
        : [],
    ),
  })),
)

/** Direct labels at the end of each line, pushed apart so they never overlap. */
const endLabels = computed(() => {
  const GAP = 18
  const items = props.series
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      variant: entry.variant,
      lineY: y(entry.values[entry.values.length - 1] ?? 0),
      y: 0,
    }))
    .sort((a, b) => a.lineY - b.lineY)
  items.forEach((item, index) => {
    const previous = items[index - 1]
    item.y = previous ? Math.max(item.lineY, previous.y + GAP) : item.lineY
  })
  // Shift back up if the last label left the plot.
  const overflow = (items[items.length - 1]?.y ?? 0) - (HEIGHT - BOTTOM)
  if (overflow > 0) items.forEach((item) => (item.y -= overflow))
  return items
})

function marker(variant: 1 | 2 | 3, cx: number, cy: number, size = 1) {
  if (variant === 1) return { kind: 'circle' as const, cx, cy, r: 4.5 * size }
  if (variant === 2) {
    const half = 4 * size
    return {
      kind: 'rect' as const,
      x: cx - half,
      y: cy - half,
      size: half * 2,
      transform: `rotate(45 ${fmt(cx)} ${fmt(cy)})`,
    }
  }
  const r = 5.5 * size
  return {
    kind: 'polygon' as const,
    points: `${fmt(cx)},${fmt(cy - r)} ${fmt(cx + r * 0.87)},${fmt(cy + r / 2)} ${fmt(cx - r * 0.87)},${fmt(cy + r / 2)}`,
  }
}

const tooltip = computed(() => {
  if (active.value === null) return null
  const index = active.value
  const rows = props.series.map((entry) => ({
    id: entry.id,
    label: entry.label,
    variant: entry.variant,
    value: props.formatValue(entry.values[index] ?? 0),
  }))
  const width = 220
  const height = 34 + rows.length * 22
  const left = x(index) + 12
  return {
    title: props.xLabels[index] ?? '',
    rows,
    width,
    height,
    x: fmt(left + width > WIDTH ? x(index) - width - 12 : left),
    y: fmt(TOP + 4),
    lineX: fmt(x(index)),
  }
})

function readout(index: number) {
  const values = props.series
    .map((entry) => `${entry.label}: ${props.formatValue(entry.values[index] ?? 0)}`)
    .join(', ')
  return `${props.xLabels[index]}: ${values}`
}

function onKeydown(event: KeyboardEvent) {
  const last = count.value - 1
  const current = active.value
  let next: number | null = null
  if (event.key === 'ArrowRight') next = current === null ? 0 : Math.min(last, current + 1)
  else if (event.key === 'ArrowLeft') next = current === null ? last : Math.max(0, current - 1)
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = last
  else if (event.key === 'Escape') active.value = null
  if (next === null) return
  event.preventDefault()
  active.value = next
  announcement.value = readout(next)
}

const hitWidth = computed(() => (count.value <= 1 ? PLOT_W : PLOT_W / (count.value - 1)))
</script>

<template>
  <div
    class="ui-line-chart"
    tabindex="0"
    role="group"
    :aria-label="`${title}. ${t('ui.chart.keyboardHint')}`"
    @keydown="onKeydown"
    @blur="active = null"
  >
    <svg
      class="ui-chart"
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      role="img"
      :aria-labelledby="`${titleId} ${descId}`"
      @pointerleave="active = null"
    >
      <title :id="titleId">{{ title }}</title>
      <desc :id="descId">{{ description }}</desc>

      <g aria-hidden="true">
        <g v-for="value in scale.ticks" :key="value">
          <line
            class="ui-chart__grid"
            :class="{ 'ui-chart__grid--strong': value === 0 }"
            :x1="LEFT"
            :x2="LEFT + PLOT_W"
            :y1="fmt(y(value))"
            :y2="fmt(y(value))"
          />
          <text class="ui-chart__tick" :x="LEFT - 8" :y="fmt(y(value) + 4)" text-anchor="end">
            {{ tick(value) }}
          </text>
        </g>
        <text
          v-for="entry in xTicks"
          :key="entry.index"
          class="ui-chart__tick"
          :x="entry.x"
          :y="HEIGHT - 10"
          text-anchor="middle"
        >
          {{ entry.label }}
        </text>

        <g
          v-for="line in lines"
          :key="line.id"
          :class="`ui-chart__series ui-chart__series--${line.variant}`"
        >
          <path class="ui-chart__line" :d="line.path" />
          <template v-for="point in line.markers" :key="point.index">
            <template v-for="shape in [marker(line.variant, point.cx, point.cy)]" :key="shape.kind">
              <circle
                v-if="shape.kind === 'circle'"
                class="ui-chart__marker"
                :cx="fmt(shape.cx)"
                :cy="fmt(shape.cy)"
                :r="shape.r"
              />
              <rect
                v-else-if="shape.kind === 'rect'"
                class="ui-chart__marker"
                :x="fmt(shape.x)"
                :y="fmt(shape.y)"
                :width="shape.size"
                :height="shape.size"
                :transform="shape.transform"
              />
              <polygon v-else class="ui-chart__marker" :points="shape.points" />
            </template>
          </template>
        </g>

        <g v-for="label in endLabels" :key="`label-${label.id}`">
          <line
            v-if="Math.abs(label.y - label.lineY) > 2"
            class="ui-chart__grid"
            :x1="LEFT + PLOT_W + 4"
            :y1="fmt(label.lineY)"
            :x2="LEFT + PLOT_W + 10"
            :y2="fmt(label.y)"
          />
          <text class="ui-chart__end-label" :x="LEFT + PLOT_W + 12" :y="fmt(label.y + 4)">
            {{ label.label }}
          </text>
        </g>

        <rect
          v-for="(_, index) in xLabels"
          :key="`hit-${index}`"
          class="ui-chart__hit"
          :x="fmt(x(index) - hitWidth / 2)"
          :y="TOP"
          :width="fmt(hitWidth)"
          :height="PLOT_H"
          @pointerenter="active = index"
        />

        <template v-if="tooltip">
          <line
            class="ui-chart__crosshair"
            :x1="tooltip.lineX"
            :x2="tooltip.lineX"
            :y1="TOP"
            :y2="TOP + PLOT_H"
          />
          <g class="ui-chart__tooltip" :transform="`translate(${tooltip.x} ${tooltip.y})`">
            <rect :width="tooltip.width" :height="tooltip.height" rx="4" />
            <text class="ui-chart__tooltip-title" x="12" y="22">{{ tooltip.title }}</text>
            <g
              v-for="(row, index) in tooltip.rows"
              :key="row.id"
              :transform="`translate(12 ${44 + index * 22})`"
            >
              <g :class="`ui-chart__series ui-chart__series--${row.variant}`">
                <line class="ui-chart__line" x1="0" x2="18" y1="-4" y2="-4" />
              </g>
              <text class="ui-chart__tooltip-value" x="26" y="0">{{ row.value }}</text>
              <text class="ui-chart__tooltip-text" :x="tooltip.width - 24" y="0" text-anchor="end">
                {{ row.label }}
              </text>
            </g>
          </g>
        </template>
      </g>
    </svg>
    <p class="kern-sr-only" aria-live="polite">{{ announcement }}</p>
  </div>
</template>
