<script setup lang="ts">
import type { ChangeKind } from '#layers/canvas/shared/compare'
import { compareContents, summarize } from '#layers/canvas/shared/compare'
import type { CanvasContent } from '#layers/canvas/shared/content'

/**
 * Differences between two states, field by field. Every change carries a
 * text label (never colour alone).
 */
const props = withDefaults(
  defineProps<{
    before: CanvasContent
    after: CanvasContent
    showUnchanged?: boolean
    headingLevel?: 3 | 4
  }>(),
  { showUnchanged: false, headingLevel: 3 },
)

const { t } = useI18n()
const comparison = computed(() => compareContents(props.before, props.after))
const summary = computed(() => summarize(comparison.value))
const identical = computed(() => Object.values(summary.value).every((count) => count === 0))

const VARIANTS: Record<ChangeKind, 'success' | 'danger' | 'warning' | 'info' | 'neutral'> = {
  added: 'success',
  removed: 'danger',
  changed: 'warning',
  moved: 'info',
  unchanged: 'neutral',
}

function visible(kind: ChangeKind) {
  return props.showUnchanged || kind !== 'unchanged'
}
</script>

<template>
  <div class="ui-stack">
    <p class="kern-body cv-meta" aria-live="polite">
      {{
        identical
          ? t('canvas.versions.comparison.same')
          : t('canvas.versions.comparison.summary', { ...summary })
      }}
    </p>
    <div class="cv-summary">
      <section v-for="entry in comparison" :key="entry.field" class="cv-summary__field">
        <component :is="`h${headingLevel}`" class="kern-title kern-title--small">
          {{ t(`canvas.fields.${entry.field}.title`) }}
        </component>
        <ul
          v-if="entry.changes.some((change) => visible(change.kind))"
          class="ui-plain-list cv-changes"
        >
          <template v-for="change in entry.changes" :key="change.id">
            <li v-if="visible(change.kind)" class="cv-change" :class="`cv-change--${change.kind}`">
              <UiBadge :variant="VARIANTS[change.kind]">
                {{ t(`canvas.versions.comparison.kind.${change.kind}`) }}
              </UiBadge>
              <span class="kern-body kern-body--small cv-change__text">
                <del v-if="change.kind === 'removed'">{{ change.text }}</del>
                <template v-else>{{ change.text }}</template>
              </span>
              <span v-if="change.previousField" class="kern-body kern-body--small ui-muted">
                {{
                  t('canvas.versions.comparison.previousField', {
                    field: t(`canvas.fields.${change.previousField}.title`),
                  })
                }}
              </span>
              <span
                v-if="change.previousText !== undefined"
                class="kern-body kern-body--small ui-muted"
              >
                {{ t('canvas.versions.comparison.previousText', { text: change.previousText }) }}
              </span>
            </li>
          </template>
        </ul>
        <p v-else class="kern-body kern-body--small ui-muted">
          {{
            entry.changes.length
              ? t('canvas.versions.comparison.fieldUnchanged')
              : t('canvas.versions.comparison.fieldEmpty')
          }}
        </p>
      </section>
    </div>
  </div>
</template>
