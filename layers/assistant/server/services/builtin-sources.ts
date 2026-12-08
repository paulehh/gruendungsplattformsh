import { listTasks } from '#layers/core/server/services/tasks'
import { addDays, todayKey, zonedDayKey } from '#layers/core/shared/time'
import { listAppointments } from '#layers/crm/server/services/appointments'
import { listConsultations } from '#layers/crm/server/services/consultations'
import { listNotes } from '#layers/crm/server/services/notes'
import { ADVISORY_ONLY, EVERYONE } from '../../shared/data-policy'
import { ESCALATION_SUMMARY_LABELS } from '../prompts/team-advisor'
import type { AiContextSource } from './context-sources'
import { registerAiContextSource } from './context-sources'

const NOTES = 5
const NOTE_LENGTH = 600
const SUMMARY_LENGTH = 300

const clip = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length).trimEnd()} …` : text

/** German topic of a consultation request for the model (codes of crm and of the escalation). */
const TOPICS: Record<string, string> = {
  general: 'Allgemeine Beratung',
  business_model: 'Geschäftsmodell',
  funding: 'Finanzierung und Förderung',
  legal: 'Recht und Steuern',
  ip: 'Schutzrechte',
  team: 'Team und Organisation',
  other: 'Sonstiges',
  ...ESCALATION_SUMMARY_LABELS,
}
const STATUS = { open: 'offen', scheduled: 'terminiert', done: 'erledigt', dismissed: 'verworfen' }
const KIND = { consultation: 'Beratungstermin', deadline: 'Frist', event: 'Veranstaltung' }

/**
 * Context sources the assistant brings itself: core data (tasks) and the CRM
 * it depends on (notes, consultation requests, appointments – area
 * `advisory`). Modules above the assistant register their own sources.
 * Every source checks the caller's rights before it loads.
 */
export const BUILTIN_SOURCES: AiContextSource[] = [
  {
    id: 'core.tasks',
    moduleId: 'core',
    area: 'tasks',
    dataClass: 'team_internal',
    visibleTo: EVERYONE,
    async load(db, ctx, teamId) {
      const tasks = await listTasks(db, ctx, { teamId, open: true })
      return tasks.slice(0, 8).map((task) => ({
        ref: { type: 'task', id: task.id },
        // Tasks of the advisory team are not shown to the founding team.
        visibleTo: task.audience === 'team' ? EVERYONE : ADVISORY_ONLY,
        title: task.kind === 'milestone' ? 'Offener Meilenstein' : 'Offene Aufgabe',
        text: task.dueDate ? `${task.title} (fällig ${task.dueDate})` : task.title,
      }))
    },
  },
  // Internal notes are readable by the advisory team only (`crm.note.read`).
  {
    id: 'crm.notes',
    moduleId: 'crm',
    area: 'advisory',
    dataClass: 'personal',
    visibleTo: ADVISORY_ONLY,
    async load(db, ctx, teamId) {
      if (!ctx.can('crm.note.read', { teamId })) return []
      const notes = await listNotes(db, ctx, teamId)
      return notes.slice(0, NOTES).map((note) => ({
        ref: { type: 'crm_note', id: note.id },
        title: `Beratungsnotiz vom ${zonedDayKey(note.createdAt)}`,
        text: clip(note.body, NOTE_LENGTH),
      }))
    },
  },
  {
    id: 'crm.consultations',
    moduleId: 'crm',
    area: 'advisory',
    dataClass: 'personal',
    // Founders see the requests of their own team (`crm.consultation.read`).
    visibleTo: EVERYONE,
    async load(db, ctx, teamId) {
      if (!ctx.can('crm.consultation.read', { teamId })) return []
      const requests = await listConsultations(db, ctx, { teamId, pending: true })
      return requests.slice(0, 5).map((request) => ({
        ref: { type: 'crm_consultation_request', id: request.id },
        title: `Gesprächsanfrage vom ${zonedDayKey(request.createdAt)} (${STATUS[request.status]})`,
        text: `${TOPICS[request.reason] ?? request.reason}${request.summary ? `: ${clip(request.summary, SUMMARY_LENGTH)}` : ''}`,
      }))
    },
  },
  {
    id: 'crm.appointments',
    moduleId: 'crm',
    area: 'advisory',
    dataClass: 'team_internal',
    visibleTo: EVERYONE,
    async load(db, ctx, teamId) {
      if (!ctx.can('crm.appointment.read', { teamId })) return []
      const today = todayKey()
      const past = await listAppointments(db, ctx, {
        teamId,
        from: addDays(today, -120),
        to: addDays(today, -1),
      })
      const upcoming = await listAppointments(db, ctx, {
        teamId,
        from: today,
        to: addDays(today, 60),
        limit: 3,
      })
      const last = past.at(-1)
      return [
        ...(last ? [{ entry: last, when: 'Letzter' }] : []),
        ...upcoming.map((entry) => ({ entry, when: 'Nächster' })),
      ].map(({ entry, when }) => ({
        ref: { type: 'crm_appointment', id: entry.id },
        // Internal appointments are not released to the founding team.
        visibleTo: entry.visibleToTeam ? EVERYONE : ADVISORY_ONLY,
        title: `${when} ${KIND[entry.kind]}`,
        text: `${entry.title} am ${zonedDayKey(entry.startsAt)}`,
      }))
    },
  },
]

export function registerBuiltinSources(): void {
  for (const source of BUILTIN_SOURCES) registerAiContextSource(source)
}
