<script setup lang="ts">
import type { TaskDto } from '#layers/core/shared/schemas'

/** Start page card: the next open tasks. */
const { t } = useI18n()
const format = useFormat()
const { data: tasks } = await useFetch<TaskDto[]>('/api/tasks', {
  query: { open: 'true' },
  default: () => [],
})
const next = computed(() => tasks.value.slice(0, 5))
</script>

<template>
  <UiCard :title="t('core.tasks.widget.title')">
    <ul v-if="next.length" class="ui-plain-list ui-stack ui-stack--sm ui-divided">
      <li v-for="task in next" :key="task.id">
        <p class="kern-body">
          <strong>{{ task.title }}</strong>
        </p>
        <p class="kern-body kern-body--small ui-muted">
          <template v-if="task.teamName">{{ task.teamName }} · </template>
          {{
            task.dueDate
              ? t('core.tasks.due', { date: format.day(task.dueDate) })
              : t('core.tasks.noDue')
          }}
        </p>
      </li>
    </ul>
    <p v-else class="kern-body ui-muted">{{ t('core.tasks.widget.empty') }}</p>
    <template #footer>
      <UiButton variant="secondary" to="/aufgaben" icon-right="arrow-forward">{{
        t('core.tasks.widget.all')
      }}</UiButton>
    </template>
  </UiCard>
</template>
