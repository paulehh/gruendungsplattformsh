<script setup lang="ts">
/** Team detail tab: tasks of one team. */
defineProps<{ teamId: string }>()
</script>

<template>
  <TaskList :team-id="teamId" :level="3" />
</template>
