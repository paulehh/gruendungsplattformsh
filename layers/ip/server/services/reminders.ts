import { and, asc, eq, gte, inArray, lte, notInArray, or, sql } from 'drizzle-orm'
import type { Database, Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import {
  membership,
  organization,
  organizationModule,
  team,
  teamMember,
  user,
} from '../../../core/server/db/schema'
import type { Locale } from '../../../core/shared/locale'
import { teamIdsWithModule } from '../../../core/server/services/team-modules'
import { resolveLocale } from '../../../core/shared/locale'
import type { ModuleDefinition } from '../../../core/shared/modules'
import { resolveEnabledModules } from '../../../core/shared/modules'
import { addDays, daysBetween } from '../../../core/shared/time'
import type { IpRightKind } from '../../shared/rights'
import { CLOSED_STATUSES, dueReminderStage, REMINDER_DAY_OPTIONS } from '../../shared/rights'
import { ipDeadline, ipDeadlineReminder, ipRight } from '../db/schema'
import type { ReminderMailEntry } from './reminder-mail'
import { buildReminderMail } from './reminder-mail'

export interface ReminderMail {
  to: string
  subject: string
  text: string
}

export interface ReminderRunOptions {
  db: Database
  modules: readonly ModuleDefinition[]
  /** `YYYY-MM-DD` in the platform time zone. */
  today: string
  appUrl: string
  send(mail: ReminderMail): Promise<void>
  log?(event: string, data: Record<string, unknown>): void
}

export interface ReminderRunResult {
  organizations: number
  deadlines: number
  mails: number
  failedMails: number
}

interface Claimed {
  deadlineId: string
  daysBefore: number
  teamId: string
  teamName: string
  entry: ReminderMailEntry
}

interface Recipient {
  userId: string
  name: string
  email: string
  teamId: string
  locale: Locale
}

const MAX_REMINDER_DAYS = Math.max(...REMINDER_DAY_OPTIONS)

/** Finds the reminder stages due today and claims them (unique key = sent once). */
async function claimDueReminders(
  tx: Tx,
  organizationId: string,
  today: string,
): Promise<Claimed[]> {
  const rows = await tx
    .select({
      id: ipDeadline.id,
      title: ipDeadline.title,
      dueDate: ipDeadline.dueDate,
      reminderDays: ipDeadline.reminderDays,
      done: ipDeadline.done,
      kind: ipRight.kind,
      teamId: ipRight.teamId,
      teamName: team.name,
    })
    .from(ipDeadline)
    .innerJoin(ipRight, eq(ipRight.id, ipDeadline.rightId))
    .innerJoin(team, eq(team.id, ipRight.teamId))
    .where(
      and(
        eq(ipDeadline.done, false),
        notInArray(ipRight.status, [...CLOSED_STATUSES]),
        lte(ipDeadline.dueDate, addDays(today, MAX_REMINDER_DAYS)),
        gte(ipDeadline.dueDate, today),
      ),
    )
    .orderBy(asc(ipDeadline.dueDate), asc(ipDeadline.id))
  if (rows.length === 0) return []

  const sent = await tx
    .select({
      deadlineId: ipDeadlineReminder.deadlineId,
      daysBefore: ipDeadlineReminder.daysBefore,
    })
    .from(ipDeadlineReminder)
    .where(
      inArray(
        ipDeadlineReminder.deadlineId,
        rows.map((row) => row.id),
      ),
    )

  const claimed: Claimed[] = []
  for (const row of rows) {
    const stage = dueReminderStage({
      dueDate: row.dueDate,
      today,
      reminderDays: row.reminderDays,
      sentDays: sent
        .filter((entry) => entry.deadlineId === row.id)
        .map((entry) => entry.daysBefore),
      done: row.done,
    })
    if (stage === null) continue
    const inserted = await tx
      .insert(ipDeadlineReminder)
      .values({
        organizationId,
        deadlineId: row.id,
        daysBefore: stage,
      })
      .onConflictDoNothing()
      .returning({ id: ipDeadlineReminder.id })
    // Another instance (or an earlier attempt) sent it already.
    if (inserted.length === 0) continue
    claimed.push({
      deadlineId: row.id,
      daysBefore: stage,
      teamId: row.teamId,
      teamName: row.teamName,
      entry: {
        title: row.title,
        dueDate: row.dueDate,
        kind: row.kind as IpRightKind,
        daysLeft: daysBetween(today, row.dueDate),
      },
    })
  }
  return claimed
}

/**
 * Who is reminded: the active members of the team and its lead advisor –
 * only people with an active membership in this organization. Members only
 * if the team has the module (M15); the advisory team always sees it.
 */
async function loadRecipients(
  tx: Tx,
  organizationId: string,
  teamIds: string[],
): Promise<Recipient[]> {
  const active = and(eq(membership.organizationId, organizationId), eq(membership.status, 'active'))
  const [org] = await tx
    .select({ defaultLocale: organization.defaultLocale })
    .from(organization)
    .where(eq(organization.id, organizationId))
  const fields = { userId: user.id, name: user.name, email: user.email, locale: user.locale }
  const withModule = [...(await teamIdsWithModule(tx, 'ip', teamIds))]
  const members = withModule.length
    ? await tx
        .select({ ...fields, teamId: teamMember.teamId })
        .from(teamMember)
        .innerJoin(user, eq(user.id, teamMember.userId))
        .innerJoin(membership, and(eq(membership.userId, user.id), active))
        .where(inArray(teamMember.teamId, withModule))
    : []
  const leads = await tx
    .select({ ...fields, teamId: team.id })
    .from(team)
    .innerJoin(user, eq(user.id, team.leadAdvisorId))
    .innerJoin(membership, and(eq(membership.userId, user.id), active))
    .where(inArray(team.id, teamIds))
  const unique = new Map<string, Recipient>()
  for (const recipient of [...members, ...leads]) {
    unique.set(`${recipient.teamId}:${recipient.userId}`, {
      ...recipient,
      // Each mail in the language of its recipient (M7).
      locale: resolveLocale(recipient.locale, org?.defaultLocale),
    })
  }
  return [...unique.values()]
}

async function isModuleEnabled(
  tx: Tx,
  modules: readonly ModuleDefinition[],
  moduleId: string,
): Promise<boolean> {
  const flags = await tx
    .select({ moduleId: organizationModule.moduleId, enabled: organizationModule.enabled })
    .from(organizationModule)
  return resolveEnabledModules(modules, flags).includes(moduleId)
}

/**
 * Sends today's deadline reminders for every organization. Each organization
 * runs in its own tenant transaction without a user (row level security
 * still applies). Stages are claimed before sending; a stage whose mails all
 * failed is released again, so a retry of the job picks it up – and stages
 * that went out are never sent twice.
 */
export async function runDeadlineReminders(
  options: ReminderRunOptions,
): Promise<ReminderRunResult> {
  const log = options.log ?? (() => {})
  const result: ReminderRunResult = { organizations: 0, deadlines: 0, mails: 0, failedMails: 0 }
  const organizations = await options.db.execute<{ id: string }>(
    sql`select id from app_organization_ids() as id`,
  )

  for (const { id: organizationId } of organizations.rows) {
    const scope = { organizationId, userId: null }
    const work = await withTenant(options.db, scope, async (tx) => {
      if (!(await isModuleEnabled(tx, options.modules, 'ip'))) return null
      const claimed = await claimDueReminders(tx, organizationId, options.today)
      if (claimed.length === 0) return null
      const recipients = await loadRecipients(tx, organizationId, [
        ...new Set(claimed.map((entry) => entry.teamId)),
      ])
      return { claimed, recipients }
    })
    if (!work) continue
    result.organizations += 1
    result.deadlines += work.claimed.length

    const delivered = new Set<string>()
    const teams = new Map<string, Claimed[]>()
    for (const entry of work.claimed) {
      teams.set(entry.teamId, [...(teams.get(entry.teamId) ?? []), entry])
    }
    for (const [teamId, entries] of teams) {
      for (const recipient of work.recipients.filter((r) => r.teamId === teamId)) {
        const mail = buildReminderMail({
          to: recipient.email,
          recipientName: recipient.name,
          teamName: entries[0]!.teamName,
          entries: entries.map((entry) => entry.entry),
          link: `${options.appUrl}/schutzrechte/${teamId}`,
          locale: recipient.locale,
        })
        try {
          await options.send(mail)
          result.mails += 1
          for (const entry of entries) delivered.add(entry.deadlineId)
        } catch {
          result.failedMails += 1
          log('ip.reminders.mail_failed', { organizationId, teamId, userId: recipient.userId })
        }
      }
    }

    // Nobody got the reminder: release the claim so the next attempt sends it.
    const undelivered = work.claimed.filter((entry) => !delivered.has(entry.deadlineId))
    if (undelivered.length > 0) {
      await withTenant(options.db, scope, (tx) =>
        tx
          .delete(ipDeadlineReminder)
          .where(
            or(
              ...undelivered.map((entry) =>
                and(
                  eq(ipDeadlineReminder.deadlineId, entry.deadlineId),
                  eq(ipDeadlineReminder.daysBefore, entry.daysBefore),
                ),
              ),
            ),
          ),
      )
    }
    log('ip.reminders.organization_done', {
      organizationId,
      deadlines: work.claimed.length,
      undelivered: undelivered.length,
    })
  }
  return result
}
