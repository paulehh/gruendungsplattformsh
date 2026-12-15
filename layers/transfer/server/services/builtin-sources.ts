import { and, asc, eq, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Tx } from '../../../core/server/db/client'
import {
  account,
  auditLog,
  invitation,
  link,
  membership,
  session,
  task,
  team,
  teamMember,
  user,
} from '../../../core/server/db/schema'
import { getTeam } from '../../../core/server/services/teams'
import coreDe from '../../../core/i18n/locales/de.json'
import coreEn from '../../../core/i18n/locales/en.json'
import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import { fill } from '../../../core/shared/text'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import type { AuditLabels, ExportSource, ExportTable } from './sources'
import { assertSubjectAccess, labelOf, listAuditLabels, registerExportSource } from './sources'

/**
 * Export sources for the core tables (account, organization access, teams,
 * tasks, invitations, audit trail). The core cannot depend on this module,
 * so transfer registers them itself – like the assistant does for its
 * builtin context sources. Texts in the language of the caller (M7).
 */
const messages = localized({ de, en })
const coreMessages = localized({ de: coreDe, en: coreEn })

type SourceTexts = ReturnType<typeof messages>['transfer']['sources']

const iso = (value: Date | null) => value?.toISOString() ?? null

function invitationStatus(
  text: SourceTexts,
  row: { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date },
): string {
  const statuses = text.invitations.statuses
  if (row.acceptedAt) return statuses.accepted
  if (row.revokedAt) return statuses.revoked
  if (row.expiresAt.getTime() < Date.now()) return statuses.expired
  return statuses.open
}

/** What a link is attached to: "Team …" or "Aufgabe …". */
function linkObject(text: SourceTexts, teamName: string | null, taskTitle: string | null): string {
  return taskTitle !== null
    ? fill(text.links.task, { title: taskTitle })
    : fill(text.links.team, { name: teamName ?? '' })
}

async function subjectTables(
  db: Tx,
  organizationId: string,
  subject: { userId: string; email: string },
  auditLabels: AuditLabels,
  locale: Locale,
): Promise<ExportTable[]> {
  const text = messages(locale).transfer.sources
  const core = coreMessages(locale).core
  const [person] = await db.select().from(user).where(eq(user.id, subject.userId))
  const logins = await db
    .select({ providerId: account.providerId, createdAt: account.createdAt })
    .from(account)
    .where(eq(account.userId, subject.userId))
    .orderBy(asc(account.createdAt), asc(account.id))
  const sessions = await db
    .select()
    .from(session)
    .where(eq(session.userId, subject.userId))
    .orderBy(asc(session.createdAt), asc(session.id))
  // `membership` is readable across organizations for the own person (T7).
  const memberships = await db
    .select()
    .from(membership)
    .where(
      and(eq(membership.userId, subject.userId), eq(membership.organizationId, organizationId)),
    )
  const teams = await db
    .select({ name: team.name, position: teamMember.position, since: teamMember.createdAt })
    .from(teamMember)
    .innerJoin(team, eq(team.id, teamMember.teamId))
    .where(eq(teamMember.userId, subject.userId))
    .orderBy(asc(team.name), asc(teamMember.id))
  const leadOf = await db
    .select({ name: team.name, status: team.status })
    .from(team)
    .where(eq(team.leadAdvisorId, subject.userId))
    .orderBy(asc(team.name), asc(team.id))
  const tasks = await db
    .select({ task, teamName: team.name })
    .from(task)
    .leftJoin(team, eq(team.id, task.teamId))
    .where(or(eq(task.assigneeId, subject.userId), eq(task.createdBy, subject.userId)))
    .orderBy(asc(task.createdAt), asc(task.id))
  const invitations = await db
    .select()
    .from(invitation)
    .where(
      or(
        sql`lower(${invitation.email}) = ${subject.email.toLowerCase()}`,
        eq(invitation.invitedBy, subject.userId),
      ),
    )
    .orderBy(asc(invitation.createdAt), asc(invitation.id))
  const audit = await db
    .select()
    .from(auditLog)
    .where(or(eq(auditLog.actorId, subject.userId), eq(auditLog.entityId, subject.userId)))
    .orderBy(asc(auditLog.createdAt), asc(auditLog.id))

  // Links to files the person added (N1), with the object they belong to.
  const linkTask = alias(task, 'link_task')
  const linkTeam = alias(team, 'link_team')
  const links = await db
    .select({ link, teamName: linkTeam.name, taskTitle: linkTask.title })
    .from(link)
    .leftJoin(linkTeam, eq(linkTeam.id, link.teamId))
    .leftJoin(linkTask, eq(linkTask.id, link.taskId))
    .where(eq(link.createdBy, subject.userId))
    .orderBy(asc(link.createdAt), asc(link.id))

  const relationOf = (row: typeof task.$inferSelect) => {
    const { relations } = text.tasks
    const assigned = row.assigneeId === subject.userId
    const created = row.createdBy === subject.userId
    return assigned && created ? relations.both : assigned ? relations.assignee : relations.creator
  }

  return [
    {
      id: 'core.account',
      title: text.account.title,
      columns: [
        { key: 'name', label: text.account.name },
        { key: 'email', label: text.account.email },
        { key: 'emailVerified', label: text.account.emailVerified, type: 'boolean' },
        { key: 'twoFactorEnabled', label: text.account.twoFactorEnabled, type: 'boolean' },
        { key: 'createdAt', label: text.account.createdAt, type: 'datetime' },
      ],
      rows: person
        ? [
            {
              name: person.name,
              email: person.email,
              emailVerified: person.emailVerified,
              // Only whether it is on – never the secret or the backup codes (two_factor).
              twoFactorEnabled: person.twoFactorEnabled,
              createdAt: iso(person.createdAt),
            },
          ]
        : [],
    },
    {
      id: 'core.logins',
      title: text.logins.title,
      columns: [
        { key: 'provider', label: text.logins.provider },
        { key: 'createdAt', label: text.logins.createdAt, type: 'datetime' },
      ],
      // Never the password hash or provider tokens.
      rows: logins.map((row) => ({
        provider: labelOf(text.logins.providers, row.providerId),
        createdAt: iso(row.createdAt),
      })),
    },
    {
      id: 'core.sessions',
      title: text.sessions.title,
      columns: [
        { key: 'createdAt', label: text.sessions.createdAt, type: 'datetime' },
        { key: 'expiresAt', label: text.sessions.expiresAt, type: 'datetime' },
        { key: 'ipAddress', label: text.sessions.ipAddress },
        { key: 'userAgent', label: text.sessions.userAgent },
      ],
      rows: sessions.map((row) => ({
        createdAt: iso(row.createdAt),
        expiresAt: iso(row.expiresAt),
        ipAddress: row.ipAddress,
        userAgent: row.userAgent,
      })),
    },
    {
      id: 'core.membership',
      title: text.membership.title,
      columns: [
        { key: 'role', label: text.membership.role },
        { key: 'status', label: text.membership.status },
        { key: 'createdAt', label: text.membership.createdAt, type: 'datetime' },
      ],
      rows: memberships.map((row) => ({
        role: core.roles[row.role],
        status: text.membership.statuses[row.status],
        createdAt: iso(row.createdAt),
      })),
    },
    {
      id: 'core.team_members',
      title: text.teams.title,
      columns: [
        { key: 'team', label: text.teams.team },
        { key: 'position', label: text.teams.position },
        { key: 'since', label: text.teams.since, type: 'datetime' },
      ],
      rows: teams.map((row) => ({ team: row.name, position: row.position, since: iso(row.since) })),
    },
    {
      id: 'core.lead_advisor',
      title: text.leadAdvisor.title,
      columns: [
        { key: 'team', label: text.leadAdvisor.team },
        { key: 'status', label: text.leadAdvisor.status },
      ],
      rows: leadOf.map((row) => ({ team: row.name, status: core.teamStatus[row.status] })),
    },
    {
      id: 'core.tasks',
      title: text.tasks.title,
      columns: [
        { key: 'team', label: text.tasks.team },
        { key: 'title', label: text.tasks.taskTitle },
        { key: 'description', label: text.tasks.description },
        { key: 'kind', label: text.tasks.kind },
        { key: 'status', label: text.tasks.status },
        { key: 'dueDate', label: text.tasks.dueDate, type: 'date' },
        { key: 'relation', label: text.tasks.relation },
        { key: 'createdAt', label: text.tasks.createdAt, type: 'datetime' },
      ],
      rows: tasks.map(({ task: row, teamName }) => ({
        team: teamName,
        title: row.title,
        description: row.description,
        kind: core.tasks.kind[row.kind],
        status: core.tasks.status[row.status],
        dueDate: row.dueDate,
        relation: relationOf(row),
        createdAt: iso(row.createdAt),
      })),
    },
    {
      id: 'core.links',
      title: text.links.title,
      columns: [
        { key: 'object', label: text.links.object },
        { key: 'title', label: text.links.linkTitle },
        { key: 'url', label: text.links.url },
        { key: 'createdAt', label: text.links.createdAt, type: 'datetime' },
      ],
      rows: links.map((row) => ({
        object: linkObject(text, row.teamName, row.taskTitle),
        title: row.link.title,
        url: row.link.url,
        createdAt: iso(row.link.createdAt),
      })),
    },
    {
      id: 'core.invitations',
      title: text.invitations.title,
      columns: [
        { key: 'relation', label: text.invitations.relation },
        { key: 'role', label: text.invitations.role },
        { key: 'status', label: text.invitations.status },
        { key: 'createdAt', label: text.invitations.createdAt, type: 'datetime' },
        { key: 'expiresAt', label: text.invitations.expiresAt, type: 'datetime' },
      ],
      // Invitations the person sent name other people: only role and dates.
      rows: invitations.map((row) => ({
        relation:
          row.email.toLowerCase() === subject.email.toLowerCase()
            ? text.invitations.relations.received
            : text.invitations.relations.sent,
        role: core.roles[row.role],
        status: invitationStatus(text, row),
        createdAt: iso(row.createdAt),
        expiresAt: iso(row.expiresAt),
      })),
    },
    {
      id: 'core.audit_log',
      title: text.audit.title,
      columns: [
        { key: 'createdAt', label: text.audit.createdAt, type: 'datetime' },
        { key: 'action', label: text.audit.action },
        { key: 'relation', label: text.audit.relation },
      ],
      rows: audit.map((row) => ({
        createdAt: iso(row.createdAt),
        action: labelOf(auditLabels, row.action),
        relation:
          row.actorId === subject.userId
            ? text.audit.relations.actor
            : text.audit.relations.subject,
      })),
    },
  ]
}

async function teamTables(
  db: Tx,
  teamId: string,
  isFounder: boolean,
  locale: Locale,
): Promise<ExportTable[]> {
  const core = coreMessages(locale).core
  const assignee = alias(user, 'assignee')
  const tasks = await db
    .select({ task, assigneeName: assignee.name })
    .from(task)
    .leftJoin(assignee, eq(assignee.id, task.assigneeId))
    .where(
      and(
        eq(task.teamId, teamId),
        // Same rule as listTasks: founders only see tasks addressed to the team.
        isFounder ? eq(task.audience, 'team') : undefined,
      ),
    )
    .orderBy(asc(task.createdAt), asc(task.id))
  const t = messages(locale).transfer.sources.teamTasks
  return [
    {
      id: 'core.tasks',
      title: t.title,
      columns: [
        { key: 'title', label: t.taskTitle },
        { key: 'description', label: t.description },
        { key: 'kind', label: t.kind },
        { key: 'status', label: t.status },
        { key: 'dueDate', label: t.dueDate, type: 'date' },
        { key: 'assignee', label: t.assignee },
        { key: 'completedAt', label: t.completedAt, type: 'datetime' },
        { key: 'createdAt', label: t.createdAt, type: 'datetime' },
      ],
      rows: tasks.map(({ task: row, assigneeName }) => ({
        title: row.title,
        description: row.description,
        kind: core.tasks.kind[row.kind],
        status: core.tasks.status[row.status],
        dueDate: row.dueDate,
        assignee: assigneeName,
        completedAt: iso(row.completedAt),
        createdAt: iso(row.createdAt),
      })),
    },
  ]
}

/** Links of the team and of its tasks (N1) – tasks only as far as the caller sees them. */
async function teamLinkTable(
  db: Tx,
  teamId: string,
  withTasks: boolean,
  isFounder: boolean,
  locale: Locale,
): Promise<ExportTable> {
  const text = messages(locale).transfer.sources
  const teamLinks = await db
    .select({ link, teamName: team.name })
    .from(link)
    .innerJoin(team, eq(team.id, link.teamId))
    .where(eq(link.teamId, teamId))
    .orderBy(asc(link.createdAt), asc(link.id))
  const taskLinks = withTasks
    ? await db
        .select({ link, taskTitle: task.title })
        .from(link)
        .innerJoin(task, eq(task.id, link.taskId))
        .where(and(eq(task.teamId, teamId), isFounder ? eq(task.audience, 'team') : undefined))
        .orderBy(asc(link.createdAt), asc(link.id))
    : []
  const rows = [
    ...teamLinks.map((row) => ({ ...row, taskTitle: null })),
    ...taskLinks.map((row) => ({ ...row, teamName: null })),
  ]
  return {
    id: 'core.team_links',
    title: text.teamLinks.title,
    columns: [
      { key: 'object', label: text.links.object },
      { key: 'title', label: text.links.linkTitle },
      { key: 'url', label: text.links.url },
      { key: 'createdAt', label: text.links.createdAt, type: 'datetime' },
    ],
    rows: rows.map((row) => ({
      object: linkObject(text, row.teamName, row.taskTitle),
      title: row.link.title,
      url: row.link.url,
      createdAt: iso(row.link.createdAt),
    })),
  }
}

export const coreExportSource: ExportSource = {
  id: 'core',
  moduleId: 'core',
  // The subject access and team package entries are written by this module.
  auditLabels: {
    de: { ...coreDe.audit.actions, ...de.audit.actions },
    en: { ...coreEn.audit.actions, ...en.audit.actions },
  },
  subjectColumns: [
    'session.user_id',
    'account.user_id',
    'two_factor.user_id',
    'membership.user_id',
    'invitation.invited_by',
    'team.lead_advisor_id',
    'team_member.user_id',
    'task.assignee_id',
    'task.created_by',
    'link.created_by',
    'audit_log.actor_id',
  ],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    return {
      tables: await subjectTables(
        db,
        ctx.organization.id,
        subject,
        listAuditLabels(ctx.locale),
        ctx.locale,
      ),
    }
  },
  async team(db, ctx, teamId) {
    // getTeam checks `core.team.read` (404 unknown, 403 other team).
    const found = await getTeam(db, ctx, teamId)
    const text = messages(ctx.locale).transfer.sources
    const core = coreMessages(ctx.locale).core
    const t = text.team
    const m = text.members
    const tables: ExportTable[] = [
      {
        id: 'core.team',
        title: t.title,
        columns: [
          { key: 'name', label: t.name },
          { key: 'tagline', label: t.tagline },
          { key: 'description', label: t.description },
          { key: 'university', label: t.university },
          { key: 'phase', label: t.phase },
          { key: 'status', label: t.status },
          { key: 'foundedOn', label: t.foundedOn, type: 'date' },
          { key: 'leadAdvisor', label: t.leadAdvisor },
          { key: 'createdAt', label: t.createdAt, type: 'datetime' },
        ],
        rows: [
          {
            name: found.name,
            tagline: found.tagline,
            description: found.description,
            university: found.universityName,
            phase: found.phaseName,
            status: core.teamStatus[found.status],
            foundedOn: found.foundedOn,
            leadAdvisor: found.leadAdvisorName,
            createdAt: found.createdAt,
          },
        ],
      },
    ]
    const members = await db
      .select({
        name: user.name,
        email: user.email,
        position: teamMember.position,
        since: teamMember.createdAt,
      })
      .from(teamMember)
      .innerJoin(user, eq(user.id, teamMember.userId))
      .where(eq(teamMember.teamId, teamId))
      .orderBy(asc(user.name), asc(teamMember.id))
    tables.push({
      id: 'core.team_members',
      title: m.title,
      columns: [
        { key: 'name', label: m.name },
        { key: 'email', label: m.email },
        { key: 'position', label: m.position },
        { key: 'since', label: m.since, type: 'datetime' },
      ],
      rows: members.map((row) => ({ ...row, since: iso(row.since) })),
    })
    const withTasks = ctx.can('core.task.read', { teamId })
    if (withTasks) {
      tables.push(...(await teamTables(db, teamId, ctx.actor.role === 'founder', ctx.locale)))
    }
    tables.push(
      await teamLinkTable(db, teamId, withTasks, ctx.actor.role === 'founder', ctx.locale),
    )
    return { tables }
  },
}

export function registerBuiltinExportSources(): void {
  registerExportSource(coreExportSource)
}
