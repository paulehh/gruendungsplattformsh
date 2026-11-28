<script setup lang="ts">
import type { ComparisonSummary, DimensionComparison } from '#layers/readiness/shared/logic'
import type { DimensionHintDto, ModelDimensionDto } from '#layers/readiness/shared/types'
import { MAX_LEVEL } from '#layers/readiness/shared/types'

/**
 * Self versus external assessment per dimension as a dumbbell on the 1–9
 * scale. Every value is also written out as text, deviations carry a label
 * (not only a color) and the rationales of both sides sit right below.
 */
const props = defineProps<{
  comparison: ComparisonSummary
  dimensions: ModelDimensionDto[]
  /** Hints of other modules per dimension (e.g. the state of the team's IP rights). */
  hints?: DimensionHintDto[]
}>()

const { t } = useI18n()
const format = useFormat()

const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1)
const x = (level: number) => 16 + (level - 1) * 41
const TRACK_WIDTH = x(MAX_LEVEL) + 16

function levelTitle(dimensionId: string, level: number | null): string {
  if (level === null) return ''
  return (
    props.dimensions.find((d) => d.id === dimensionId)?.levels.find((l) => l.level === level)
      ?.title ?? ''
  )
}

function badge(row: DimensionComparison): {
  variant: 'success' | 'info' | 'warning' | 'neutral'
  label: string
} {
  if (row.deviation === 'aligned')
    return { variant: 'success', label: t('readiness.deviation.aligned') }
  if (row.deviation === 'incomplete') {
    const key = row.self !== null ? 'onlySelf' : row.external !== null ? 'onlyExternal' : 'none'
    return { variant: 'neutral', label: t(`readiness.deviation.${key}`) }
  }
  const distance = Math.abs(row.delta ?? 0)
  return {
    variant: row.deviation === 'major' ? 'warning' : 'info',
    label: t(
      row.deviation === 'major' ? 'readiness.deviation.major' : 'readiness.deviation.minor',
      { n: distance },
      distance,
    ),
  }
}

function hintsFor(dimensionId: string): DimensionHintDto[] {
  const key = props.dimensions.find((d) => d.id === dimensionId)?.key
  return key ? (props.hints ?? []).filter((hint) => hint.dimensionKey === key) : []
}

/** Formats the calendar-day parameters of a hint. */
function hintParams(
  hint: DimensionHintDto,
  params: Record<string, string | number> | undefined,
): Record<string, string | number> {
  const result = { ...params }
  for (const name of hint.dayParams ?? []) {
    const value = result[name]
    if (typeof value === 'string') result[name] = format.day(value)
  }
  return result
}

function hintText(hint: DimensionHintDto): string {
  const params = hintParams(hint, hint.params)
  return hint.count === undefined ? t(hint.textKey, params) : t(hint.textKey, params, hint.count)
}

const summaryText = computed(() => {
  const c = props.comparison
  if (!c.complete) return null
  return t('readiness.comparison.summary', {
    major: c.majorCount,
    minor: c.minorCount,
    aligned: c.alignedCount,
  })
})
</script>

<template>
  <div class="rd-comparison">
    <div class="rd-comparison__averages">
      <p v-if="comparison.selfAverage !== null" class="kern-body">
        {{ $t('readiness.comparison.selfAverage') }}
        <strong>{{ format.decimal(comparison.selfAverage) }}</strong>
      </p>
      <p v-if="comparison.externalAverage !== null" class="kern-body">
        {{ $t('readiness.comparison.externalAverage') }}
        <strong>{{ format.decimal(comparison.externalAverage) }}</strong>
      </p>
      <p v-if="summaryText" class="kern-body ui-muted">{{ summaryText }}</p>
    </div>

    <ol class="ui-plain-list rd-comparison__rows">
      <li
        v-for="row in comparison.rows"
        :key="row.dimensionId"
        class="rd-row"
        :class="`rd-row--${row.deviation}`"
      >
        <div class="rd-row__head">
          <h3 class="kern-title kern-title--small">{{ row.name }}</h3>
          <UiBadge :variant="badge(row).variant">{{ badge(row).label }}</UiBadge>
        </div>

        <svg class="ui-chart rd-row__track" :viewBox="`0 0 ${TRACK_WIDTH} 44`" aria-hidden="true">
          <line
            class="ui-chart__grid ui-chart__grid--strong"
            :x1="x(1)"
            y1="16"
            :x2="x(MAX_LEVEL)"
            y2="16"
          />
          <g v-for="level in LEVELS" :key="level">
            <line
              class="ui-chart__grid ui-chart__grid--strong"
              :x1="x(level)"
              y1="12"
              :x2="x(level)"
              y2="20"
            />
            <text class="ui-chart__tick" :x="x(level)" y="38" text-anchor="middle">
              {{ level }}
            </text>
          </g>
          <line
            v-if="row.self !== null && row.external !== null && row.self !== row.external"
            class="rd-row__connector"
            :class="{ 'rd-row__connector--major': row.deviation === 'major' }"
            :x1="x(row.self)"
            y1="16"
            :x2="x(row.external)"
            y2="16"
          />
          <g v-if="row.self !== null" class="ui-chart__series ui-chart__series--1">
            <circle class="ui-chart__marker" :cx="x(row.self)" cy="16" r="9" />
          </g>
          <g v-if="row.external !== null" class="ui-chart__series ui-chart__series--2">
            <rect
              class="ui-chart__marker"
              :x="x(row.external) - 4.5"
              y="11.5"
              width="9"
              height="9"
              :transform="`rotate(45 ${x(row.external)} 16)`"
            />
          </g>
        </svg>

        <p class="kern-body kern-body--small rd-row__values">
          <span>
            {{ $t('readiness.kind.self') }}:
            <strong>{{ row.self === null ? '–' : $t('readiness.levelN', { n: row.self }) }}</strong>
            <template v-if="row.self !== null">
              „{{ levelTitle(row.dimensionId, row.self) }}“</template
            >
          </span>
          <span>
            {{ $t('readiness.kind.external') }}:
            <strong>{{
              row.external === null ? '–' : $t('readiness.levelN', { n: row.external })
            }}</strong>
            <template v-if="row.external !== null">
              „{{ levelTitle(row.dimensionId, row.external) }}“</template
            >
          </span>
          <span
            v-if="row.direction === 'self_higher' || row.direction === 'external_higher'"
            class="ui-muted"
          >
            {{ $t(`readiness.direction.${row.direction}`) }}
          </span>
        </p>

        <div v-for="hint in hintsFor(row.dimensionId)" :key="hint.id" class="rd-row__hint">
          <UiIcon :name="hint.icon" size="sm" class="rd-row__hint-icon" />
          <div>
            <p class="kern-body kern-body--small">{{ hintText(hint) }}</p>
            <p v-if="hint.detailKey" class="kern-body kern-body--small">
              {{ t(hint.detailKey, hintParams(hint, hint.detailParams)) }}
            </p>
            <NuxtLink :to="hint.to" class="kern-link kern-body--small">
              {{ t(hint.linkKey) }}
            </NuxtLink>
          </div>
        </div>

        <details v-if="row.selfRationale || row.externalRationale" class="rd-row__details">
          <summary>
            {{ $t('readiness.comparison.showRationales', { dimension: row.name }) }}
          </summary>
          <div class="ui-grid ui-grid--2 rd-row__rationales">
            <div v-if="row.self !== null">
              <h4 class="kern-label">{{ $t('readiness.comparison.selfRationale') }}</h4>
              <p class="kern-body kern-body--small rd-prewrap">{{ row.selfRationale || '–' }}</p>
              <p v-if="row.selfEvidence" class="kern-body kern-body--small rd-prewrap ui-muted">
                {{ $t('readiness.fields.evidence') }}: {{ row.selfEvidence }}
              </p>
            </div>
            <div v-if="row.external !== null">
              <h4 class="kern-label">{{ $t('readiness.comparison.externalRationale') }}</h4>
              <p class="kern-body kern-body--small rd-prewrap">
                {{ row.externalRationale || '–' }}
              </p>
              <p v-if="row.externalEvidence" class="kern-body kern-body--small rd-prewrap ui-muted">
                {{ $t('readiness.fields.evidence') }}: {{ row.externalEvidence }}
              </p>
            </div>
          </div>
        </details>
      </li>
    </ol>

    <details class="rd-table-view">
      <summary>{{ $t('readiness.comparison.showTable') }}</summary>
      <div class="ui-table-wrap">
        <table class="kern-table">
          <caption class="kern-sr-only">
            {{
              $t('readiness.comparison.tableCaption')
            }}
          </caption>
          <thead class="kern-table__head">
            <tr class="kern-table__row">
              <th scope="col" class="kern-table__header">{{ $t('readiness.dimension') }}</th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ $t('readiness.kind.self') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ $t('readiness.kind.external') }}
              </th>
              <th scope="col" class="kern-table__header">
                {{ $t('readiness.comparison.deviation') }}
              </th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr v-for="row in comparison.rows" :key="row.dimensionId" class="kern-table__row">
              <th scope="row" class="kern-table__cell">{{ row.name }}</th>
              <td class="kern-table__cell kern-table__cell--numeric">{{ row.self ?? '–' }}</td>
              <td class="kern-table__cell kern-table__cell--numeric">{{ row.external ?? '–' }}</td>
              <td class="kern-table__cell">{{ badge(row).label }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  </div>
</template>
