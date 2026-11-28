<script setup lang="ts">
import type { DimensionHistory } from '#layers/readiness/shared/logic'
import { MAX_LEVEL } from '#layers/readiness/shared/types'

/**
 * Level per dimension over the assessment rounds as small multiples: one
 * small chart per dimension on the same 1–9 scale, instead of twelve lines
 * in one plot.
 */
const props = defineProps<{ history: DimensionHistory[] }>()

const format = useFormat()
const { t } = useI18n()

const WIDTH = 220
const HEIGHT = 132
const LEFT = 22
const RIGHT = 12
const TOP = 10
const BOTTOM = 26
const GRID = [1, 5, MAX_LEVEL]

const roundCount = computed(() => props.history[0]?.points.length ?? 0)
const x = (index: number) =>
  roundCount.value <= 1
    ? (LEFT + WIDTH - RIGHT) / 2
    : LEFT + (index * (WIDTH - LEFT - RIGHT)) / (roundCount.value - 1)
const y = (level: number) => TOP + ((MAX_LEVEL - level) * (HEIGHT - TOP - BOTTOM)) / (MAX_LEVEL - 1)

/** Path through all non-null points; gaps start a new segment. */
function path(values: Array<number | null>): string {
  let d = ''
  let drawing = false
  values.forEach((value, index) => {
    if (value === null) {
      drawing = false
      return
    }
    d += `${drawing ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)} `
    drawing = true
  })
  return d.trim()
}

function last(values: Array<number | null>): number | null {
  for (let i = values.length - 1; i >= 0; i--) if (values[i] !== null) return values[i]!
  return null
}

const panels = computed(() =>
  props.history.map((dimension) => {
    const self = dimension.points.map((point) => point.self)
    const external = dimension.points.map((point) => point.external)
    return {
      ...dimension,
      selfPath: path(self),
      externalPath: path(external),
      selfLast: last(self),
      externalLast: last(external),
      description: dimension.points
        .map(
          (point) =>
            `${point.title}: ${t('readiness.kind.self')} ${point.self ?? '–'}, ${t('readiness.kind.external')} ${point.external ?? '–'}`,
        )
        .join('; '),
    }
  }),
)
</script>

<template>
  <div class="rd-history">
    <ReadinessLegend />
    <div class="rd-history__grid">
      <figure v-for="panel in panels" :key="panel.dimensionId" class="rd-history__panel">
        <figcaption>
          <span class="kern-label">{{ panel.shortName }}</span>
          <span class="kern-body kern-body--small ui-muted">
            {{
              $t('readiness.history.latest', {
                self: panel.selfLast ?? '–',
                external: panel.externalLast ?? '–',
              })
            }}
          </span>
        </figcaption>
        <svg
          class="ui-chart"
          :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
          role="img"
          :aria-label="`${panel.name}. ${panel.description}`"
        >
          <g aria-hidden="true">
            <g v-for="level in GRID" :key="level">
              <line
                class="ui-chart__grid"
                :x1="LEFT"
                :y1="y(level)"
                :x2="WIDTH - RIGHT"
                :y2="y(level)"
              />
              <text class="ui-chart__tick" :x="LEFT - 8" :y="y(level) + 4" text-anchor="end">
                {{ level }}
              </text>
            </g>
            <text
              v-for="(point, index) in panel.points"
              :key="point.roundId"
              class="ui-chart__tick"
              :x="x(index)"
              :y="HEIGHT - 6"
              text-anchor="middle"
            >
              {{ index + 1 }}
            </text>
            <g class="ui-chart__series ui-chart__series--1">
              <path class="ui-chart__line" :d="panel.selfPath" />
              <template v-for="(point, index) in panel.points" :key="point.roundId">
                <circle
                  v-if="point.self !== null"
                  class="ui-chart__marker"
                  :cx="x(index)"
                  :cy="y(point.self)"
                  r="6"
                >
                  <title>
                    {{ point.title }} ({{ format.date(point.date) }}):
                    {{ $t('readiness.kind.self') }} –
                    {{ $t('readiness.levelN', { n: point.self }) }}
                  </title>
                </circle>
              </template>
            </g>
            <g class="ui-chart__series ui-chart__series--2">
              <path class="ui-chart__line" :d="panel.externalPath" />
              <template v-for="(point, index) in panel.points" :key="point.roundId">
                <rect
                  v-if="point.external !== null"
                  class="ui-chart__marker"
                  :x="x(index) - 3.5"
                  :y="y(point.external) - 3.5"
                  width="7"
                  height="7"
                  :transform="`rotate(45 ${x(index)} ${y(point.external)})`"
                >
                  <title>
                    {{ point.title }} ({{ format.date(point.date) }}):
                    {{ $t('readiness.kind.external') }} –
                    {{ $t('readiness.levelN', { n: point.external }) }}
                  </title>
                </rect>
              </template>
            </g>
          </g>
        </svg>
      </figure>
    </div>
    <p class="kern-body kern-body--small ui-muted">{{ $t('readiness.history.axisHint') }}</p>
  </div>
</template>
