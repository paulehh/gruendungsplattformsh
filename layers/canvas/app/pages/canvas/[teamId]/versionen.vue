<script setup lang="ts">
import type { CanvasContent } from '#layers/canvas/shared/content'
import { emptyContent } from '#layers/canvas/shared/content'
import type {
  CanvasBoardDto,
  CanvasTeamDto,
  CanvasVersionDetailDto,
  CanvasVersionDto,
} from '#layers/canvas/shared/schemas'

definePageMeta({ module: 'canvas', access: 'canvas.board.read' })

const { t } = useI18n()
const route = useRoute()
const format = useFormat()
const toast = useToast()
const apiError = useApiError()
const { can } = usePermissions()

const teamId = computed(() => String(route.params.teamId))
const { data, error } = await useFetch<CanvasTeamDto>(() => `/api/canvas/teams/${teamId.value}`)
if (error.value || !data.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 404, fatal: true })
}
const board = computed(() => data.value?.board ?? null)
const teamName = computed(() => data.value?.team.name ?? '')
const editable = computed(() => can('canvas.board.edit', { teamId: teamId.value }))
useHead({ title: () => `${t('canvas.versions.title')} – ${teamName.value}` })

const { data: versions, refresh } = await useFetch<CanvasVersionDto[]>(
  () => `/api/canvas/boards/${board.value?.id}/versions`,
  { default: () => [], immediate: Boolean(board.value) },
)

function versionLabel(version: CanvasVersionDto) {
  return version.source === 'before_restore'
    ? t('canvas.versions.beforeRestore', { name: version.name })
    : version.name
}

// --- comparison -------------------------------------------------------------------
const CURRENT = 'current'
const from = ref<string>(versions.value[0]?.id ?? CURRENT)
const to = ref<string>(CURRENT)
const showUnchanged = ref(false)
const comparisonHeading = ref<HTMLElement | null>(null)

const options = computed(() => [
  { value: CURRENT, label: t('canvas.versions.comparison.current') },
  ...versions.value.map((version) => ({
    value: version.id,
    label: `${versionLabel(version)} (${format.dateTime(version.createdAt)})`,
  })),
])

const cache = new Map<string, Promise<CanvasContent>>()
function contentOf(id: string): Promise<CanvasContent> {
  if (id === CURRENT) return Promise.resolve(board.value?.content ?? emptyContent())
  if (!cache.has(id)) {
    cache.set(
      id,
      $fetch<CanvasVersionDetailDto>(`/api/canvas/versions/${id}`).then((detail) => detail.content),
    )
  }
  return cache.get(id)!
}

const { data: pair } = await useAsyncData(
  () => `canvas-compare-${from.value}-${to.value}`,
  async () => ({ before: await contentOf(from.value), after: await contentOf(to.value) }),
  { watch: [from, to, board] },
)

async function compareWithCurrent(version: CanvasVersionDto) {
  from.value = version.id
  to.value = CURRENT
  await nextTick()
  comparisonHeading.value?.focus()
}

// --- restore ----------------------------------------------------------------------
const restoring = ref<string | null>(null)
async function restore(version: CanvasVersionDto) {
  if (!window.confirm(t('canvas.versions.restoreConfirm', { name: versionLabel(version) }))) return
  restoring.value = version.id
  try {
    await $fetch<{ board: CanvasBoardDto }>(`/api/canvas/versions/${version.id}/restore`, {
      method: 'POST',
    })
    toast.success(t('canvas.versions.restored'))
    await navigateTo(`/canvas/${teamId.value}`)
  } catch (failure) {
    toast.error(apiError(failure))
    await refresh()
  } finally {
    restoring.value = null
  }
}
</script>

<template>
  <UiPageHeader
    :title="t('canvas.versions.title')"
    :lead="t('canvas.versions.lead', { team: teamName })"
    :back-to="`/canvas/${teamId}`"
    :back-label="t('canvas.versions.back')"
  />

  <UiEmptyState
    v-if="!board || versions.length === 0"
    icon="history"
    :title="t('canvas.versions.empty.title')"
  >
    <p>{{ editable ? t('canvas.versions.empty.team') : t('canvas.versions.empty.advisory') }}</p>
    <template #actions>
      <UiButton :to="`/canvas/${teamId}`" icon="arrow-back">
        {{ t('canvas.versions.back') }}
      </UiButton>
    </template>
  </UiEmptyState>

  <template v-else>
    <section class="ui-stack" aria-labelledby="cv-versions-heading">
      <h2 id="cv-versions-heading" class="kern-heading-medium">
        {{ t('canvas.versions.listHeading') }}
      </h2>
      <div class="ui-table-wrap">
        <table class="kern-table">
          <caption class="kern-sr-only">
            {{
              t('canvas.versions.caption')
            }}
          </caption>
          <thead class="kern-table__head">
            <tr class="kern-table__row">
              <th scope="col" class="kern-table__header">
                {{ t('canvas.versions.columns.name') }}
              </th>
              <th scope="col" class="kern-table__header">
                {{ t('canvas.versions.columns.createdAt') }}
              </th>
              <th scope="col" class="kern-table__header kern-table__header--numeric">
                {{ t('canvas.versions.columns.notes') }}
              </th>
              <th scope="col" class="kern-table__header">
                {{ t('canvas.versions.columns.actions') }}
              </th>
            </tr>
          </thead>
          <tbody class="kern-table__body">
            <tr v-for="version in versions" :key="version.id" class="kern-table__row">
              <th scope="row" class="kern-table__cell cv-version__name">
                {{ versionLabel(version) }}
                <UiBadge v-if="version.source === 'before_restore'" variant="neutral">
                  {{ t('canvas.versions.auto') }}
                </UiBadge>
              </th>
              <td class="kern-table__cell">
                {{ format.dateTime(version.createdAt) }}
                <template v-if="version.createdByName">
                  <br />
                  <span class="kern-body kern-body--small ui-muted">
                    {{ t('canvas.versions.createdBy', { name: version.createdByName }) }}
                  </span>
                </template>
              </td>
              <td class="kern-table__cell kern-table__cell--numeric">{{ version.noteCount }}</td>
              <td class="kern-table__cell">
                <div class="ui-row">
                  <UiButton
                    variant="secondary"
                    size="small"
                    icon="compare-arrows"
                    :aria-label="
                      t('canvas.versions.compareLabel', {
                        name: versionLabel(version),
                        date: format.dateTime(version.createdAt),
                      })
                    "
                    @click="compareWithCurrent(version)"
                  >
                    {{ t('canvas.versions.compare') }}
                  </UiButton>
                  <UiButton
                    v-if="editable"
                    variant="tertiary"
                    size="small"
                    icon="history"
                    :loading="restoring === version.id"
                    :aria-label="
                      t('canvas.versions.restoreLabel', {
                        name: versionLabel(version),
                        date: format.dateTime(version.createdAt),
                      })
                    "
                    @click="restore(version)"
                  >
                    {{ t('canvas.versions.restore') }}
                  </UiButton>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="ui-stack" aria-labelledby="cv-compare-heading">
      <h2 id="cv-compare-heading" ref="comparisonHeading" class="kern-heading-medium" tabindex="-1">
        {{ t('canvas.versions.comparison.heading') }}
      </h2>
      <div class="cv-compare-controls">
        <UiSelect
          v-model="from"
          :label="t('canvas.versions.comparison.from')"
          :options="options"
          required
        />
        <UiSelect
          v-model="to"
          :label="t('canvas.versions.comparison.to')"
          :options="options"
          required
        />
      </div>
      <UiCheckbox v-model="showUnchanged" :label="t('canvas.versions.comparison.showUnchanged')" />
      <UiAlert
        v-if="from === to"
        variant="info"
        :title="t('canvas.versions.comparison.sameSelection')"
      />
      <CanvasComparison
        v-else-if="pair"
        :before="pair.before"
        :after="pair.after"
        :show-unchanged="showUnchanged"
      />
    </section>
  </template>
</template>
