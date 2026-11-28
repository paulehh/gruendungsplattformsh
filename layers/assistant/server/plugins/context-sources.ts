import { listTasks } from '#layers/core/server/services/tasks'
import { registerAiContextSource } from '../services/context-sources'

/** The assistant's own context source: open tasks of the team (core data). */
export default defineNitroPlugin(() => {
  registerAiContextSource({
    id: 'core.tasks',
    moduleId: 'core',
    area: 'tasks',
    dataClass: 'team_internal',
    async load(db, ctx, teamId) {
      const tasks = await listTasks(db, ctx, { teamId, open: true })
      return tasks.slice(0, 8).map((task) => ({
        ref: { type: 'task', id: task.id },
        title: task.kind === 'milestone' ? 'Offener Meilenstein' : 'Offene Aufgabe',
        text: task.dueDate ? `${task.title} (fällig ${task.dueDate})` : task.title,
      }))
    },
  })
})
