<script setup lang="ts">
import type { IpUpcomingDeadlineDto } from '#layers/ip/shared/schemas'

/** Upcoming (and overdue) deadlines; each links to its right. */
defineProps<{
  deadlines: ReadonlyArray<IpUpcomingDeadlineDto>
  /** Show the team (lists across teams). */
  showTeam?: boolean
  label: string
}>()

const { t } = useI18n()
const format = useFormat()
const { relative, state } = useIpFormat()
</script>

<template>
  <ul class="ui-plain-list ui-stack ui-stack--sm ui-divided" :aria-label="label">
    <li v-for="deadline in deadlines" :key="deadline.id" class="ip-upcoming">
      <UiIcon name="flag" size="sm" class="ip-upcoming__icon" />
      <div class="ip-upcoming__main">
        <p class="kern-body">
          <time :datetime="deadline.dueDate" class="ui-nowrap">{{
            format.day(deadline.dueDate)
          }}</time>
          ·
          <NuxtLink
            :to="`/schutzrechte/${deadline.teamId}/${deadline.rightId}`"
            class="kern-link kern-link--no-visited-state"
          >
            {{ deadline.title }}
          </NuxtLink>
        </p>
        <p class="kern-body kern-body--small ui-muted">
          {{ t(`ip.kinds.${deadline.rightKind}`) }} „{{ deadline.rightTitle }}“
          <template v-if="showTeam"> · {{ deadline.teamName }}</template>
        </p>
        <p class="ip-deadline-meta">
          <UiBadge :variant="state(deadline).variant">{{ state(deadline).label }}</UiBadge>
          <span class="kern-body kern-body--small">{{ relative(deadline.dueDate) }}</span>
        </p>
      </div>
    </li>
  </ul>
</template>
