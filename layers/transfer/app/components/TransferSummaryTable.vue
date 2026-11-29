<script setup lang="ts">
import type { PackageSummaryDto } from '#layers/transfer/shared/schemas'

/** Areas of a package with their number of entries (preview before downloading). */
const props = defineProps<{ summary: PackageSummaryDto; caption: string }>()

const { t } = useI18n()
const format = useFormat()
const total = computed(() => props.summary.tables.reduce((sum, table) => sum + table.count, 0))
const filled = computed(() => props.summary.tables.filter((table) => table.count > 0).length)
</script>

<template>
  <div class="ui-stack ui-stack--sm">
    <div class="ui-table-wrap">
      <table class="kern-table kern-table--small">
        <caption class="kern-sr-only">
          {{
            caption
          }}
        </caption>
        <thead class="kern-table__head">
          <tr class="kern-table__row">
            <th scope="col" class="kern-table__header">
              {{ t('transfer.subjectAccess.preview.area') }}
            </th>
            <th scope="col" class="kern-table__header kern-table__header--numeric">
              {{ t('transfer.subjectAccess.preview.count') }}
            </th>
          </tr>
        </thead>
        <tbody class="kern-table__body">
          <tr
            v-for="table in summary.tables"
            :key="`${table.id}-${table.title}`"
            class="kern-table__row"
          >
            <th scope="row" class="kern-table__cell">{{ table.title }}</th>
            <td class="kern-table__cell kern-table__cell--numeric">
              {{ format.count(table.count) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="kern-body ui-muted">
      {{
        t('transfer.subjectAccess.preview.total', {
          n: format.count(total),
          areas: format.count(filled),
        })
      }}
    </p>
  </div>
</template>
