<script setup lang="ts">
import type { LineKind, PlanProjection } from '#layers/finance/shared/plan'
import { LINE_KINDS, planMonths } from '#layers/finance/shared/plan'
import type { FinanceLineDto, FinanceTeamDto } from '#layers/finance/shared/schemas'
import { FINANCE_MAX_LINES } from '#layers/finance/shared/schemas'

/** Tab "Planung": settings, key figures, the lines per kind and the yearly and monthly tables (G2). */
const props = defineProps<{
  data: FinanceTeamDto
  /** Base scenario; `null` while the team has no plan. */
  projection: PlanProjection | null
  canManage: boolean
}>()
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const toast = useToast()
const apiError = useApiError()
const fmt = useFinanceFormat()
const format = useFormat()
const describe = useLineDescription()

const settingsOpen = ref(false)
const lineOpen = ref(false)
const lineKind = ref<LineKind>('revenue')
const editing = ref<FinanceLineDto | null>(null)

const months = computed(() => (props.data.plan ? planMonths(props.data.plan) : []))
const sections = computed(() =>
  LINE_KINDS.map((kind) => {
    const lines = props.data.lines.filter((line) => line.kind === kind)
    return {
      kind,
      lines: lines.map((line, index) => ({
        line,
        first: index === 0,
        last: index === lines.length - 1,
        description: describe(line, months.value, props.data.priceModels),
        years:
          props.projection?.lines
            .find((entry) => entry.id === line.id)
            ?.values.reduce<number[]>((sums, value, month) => {
              const year = Math.floor(month / 12)
              sums[year] = (sums[year] ?? 0) + value
              return sums
            }, []) ?? [],
      })),
    }
  }),
)
const yearCount = computed(() => props.projection?.years.length ?? 0)

function addLine(kind: LineKind) {
  editing.value = null
  lineKind.value = kind
  lineOpen.value = true
}
function editLine(line: FinanceLineDto) {
  editing.value = line
  lineKind.value = line.kind
  lineOpen.value = true
}

const moving = ref<string | null>(null)
async function move(line: FinanceLineDto, direction: 'up' | 'down') {
  moving.value = line.id
  try {
    await $fetch(`/api/finance/lines/${line.id}/move`, { method: 'POST', body: { direction } })
    emit('changed')
    toast.success(
      t(direction === 'up' ? 'finance.lines.movedUp' : 'finance.lines.movedDown', {
        label: line.label,
      }),
    )
  } catch (error) {
    toast.error(apiError(error))
  } finally {
    moving.value = null
  }
}
</script>

<template>
  <div class="ui-stack ui-stack--lg">
    <UiEmptyState
      v-if="!data.plan"
      icon="trending-up"
      :title="t('finance.plan.empty.title')"
      :level="2"
    >
      <p>{{ canManage ? t('finance.plan.empty.text') : t('finance.plan.empty.readOnly') }}</p>
      <UiButton v-if="canManage" icon="add" @click="settingsOpen = true">
        {{ t('finance.plan.start') }}
      </UiButton>
    </UiEmptyState>

    <template v-else-if="projection">
      <div class="ui-row ui-row--between">
        <p class="kern-body">
          {{
            t('finance.plan.summaryLine', {
              start: fmt.monthLong(data.plan.startMonth),
              years: data.plan.months / 12,
              opening: fmt.cents(data.plan.openingBalanceCents),
            })
          }}
          <span v-if="data.plan.updatedByName" class="ui-muted">
            {{
              t('finance.plan.updated', {
                name: data.plan.updatedByName,
                date: format.date(data.plan.updatedAt),
              })
            }}
          </span>
        </p>
        <UiButton v-if="canManage" variant="secondary" icon="tune" @click="settingsOpen = true">
          {{ t('finance.plan.settings') }}
        </UiButton>
      </div>

      <section class="ui-stack" aria-labelledby="fin-kpis">
        <h2 id="fin-kpis" class="kern-heading-small">{{ t('finance.kpis.title') }}</h2>
        <FinanceKpis :projection="projection" />
        <UiAlert variant="info" :title="t('finance.plan.simplifiedTitle')">
          <p>{{ t('finance.plan.simplified') }}</p>
        </UiAlert>
      </section>

      <section class="ui-stack" aria-labelledby="fin-lines">
        <h2 id="fin-lines" class="kern-heading-small">{{ t('finance.lines.title') }}</h2>
        <p class="kern-body">{{ t('finance.lines.intro') }}</p>
        <div class="fin-lines">
          <section
            v-for="section in sections"
            :key="section.kind"
            class="ui-stack ui-stack--sm"
            :aria-labelledby="`fin-kind-${section.kind}`"
          >
            <div class="ui-row ui-row--between">
              <h3 :id="`fin-kind-${section.kind}`" class="kern-title">
                {{ t(`finance.kindsPlural.${section.kind}`) }}
              </h3>
              <UiButton
                v-if="canManage"
                variant="secondary"
                icon="add"
                :disabled="data.lines.length >= FINANCE_MAX_LINES"
                @click="addLine(section.kind)"
              >
                {{ t(`finance.lines.add.${section.kind}`) }}
              </UiButton>
            </div>
            <p v-if="!section.lines.length" class="kern-body kern-body--small ui-muted">
              {{ t(`finance.lines.none.${section.kind}`) }}
            </p>
            <div
              v-else
              class="ui-table-wrap fin-scroll"
              tabindex="0"
              role="region"
              :aria-label="t(`finance.kindsPlural.${section.kind}`)"
            >
              <table class="kern-table kern-table--small fin-table">
                <caption class="kern-sr-only">
                  {{
                    t('finance.lines.caption', {
                      kind: t(`finance.kindsPlural.${section.kind}`),
                      team: data.team.name,
                    })
                  }}
                </caption>
                <thead class="kern-table__head">
                  <tr class="kern-table__row">
                    <th scope="col" class="kern-table__header">
                      {{ t('finance.plan.position') }}
                    </th>
                    <th scope="col" class="kern-table__header">
                      {{ t('finance.lines.calculation') }}
                    </th>
                    <th
                      v-for="year in yearCount"
                      :key="year"
                      scope="col"
                      class="kern-table__header kern-table__header--numeric"
                    >
                      {{ t('finance.plan.yearN', { n: year }) }}
                    </th>
                    <th v-if="canManage" scope="col" class="kern-table__header">
                      {{ t('finance.lines.actions') }}
                    </th>
                  </tr>
                </thead>
                <tbody class="kern-table__body">
                  <tr v-for="entry in section.lines" :key="entry.line.id" class="kern-table__row">
                    <th scope="row" class="kern-table__cell fin-wrap">
                      {{ entry.line.label }}
                      <span
                        v-if="entry.line.note"
                        class="kern-body kern-body--small ui-muted fin-block"
                      >
                        {{ entry.line.note }}
                      </span>
                    </th>
                    <td class="kern-table__cell fin-wrap">{{ entry.description }}</td>
                    <td
                      v-for="year in yearCount"
                      :key="year"
                      class="kern-table__cell kern-table__cell--numeric"
                      :class="{ 'fin-negative': (entry.years[year - 1] ?? 0) < 0 }"
                    >
                      {{ fmt.euros(entry.years[year - 1] ?? 0) }}
                    </td>
                    <td v-if="canManage" class="kern-table__cell">
                      <div class="fin-line-actions">
                        <UiButton
                          variant="tertiary"
                          icon="edit"
                          :aria-label="t('finance.lines.editLabel', { label: entry.line.label })"
                          @click="editLine(entry.line)"
                        >
                          {{ t('ui.actions.edit') }}
                        </UiButton>
                        <UiButton
                          variant="tertiary"
                          icon="arrow-upward"
                          icon-only
                          :disabled="entry.first || moving !== null"
                          @click="move(entry.line, 'up')"
                        >
                          {{ t('finance.lines.moveUp', { label: entry.line.label }) }}
                        </UiButton>
                        <UiButton
                          variant="tertiary"
                          icon="arrow-downward"
                          icon-only
                          :disabled="entry.last || moving !== null"
                          @click="move(entry.line, 'down')"
                        >
                          {{ t('finance.lines.moveDown', { label: entry.line.label }) }}
                        </UiButton>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </section>

      <section class="ui-stack" aria-labelledby="fin-years">
        <h2 id="fin-years" class="kern-heading-small">{{ t('finance.plan.years') }}</h2>
        <FinanceYearTable
          :projection="projection"
          :caption="t('finance.plan.yearsCaption', { team: data.team.name })"
        />
      </section>

      <section class="ui-stack" aria-labelledby="fin-months">
        <h2 id="fin-months" class="kern-heading-small">{{ t('finance.plan.months') }}</h2>
        <FinanceMonthTable :projection="projection" :team-name="data.team.name" />
      </section>
    </template>

    <template v-if="canManage">
      <FinancePlanSettingsDialog
        v-model:open="settingsOpen"
        :team-id="data.team.id"
        :plan="data.plan"
        @saved="emit('changed')"
      />
      <FinanceLineDialog
        v-if="data.plan"
        v-model:open="lineOpen"
        :team-id="data.team.id"
        :plan="data.plan"
        :price-models="data.priceModels"
        :kind="lineKind"
        :line="editing"
        @saved="emit('changed')"
        @deleted="emit('changed')"
      />
    </template>
  </div>
</template>
