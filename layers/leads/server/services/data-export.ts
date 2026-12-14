import type { ExportSource, ExportTable } from '../../../transfer/server/services/sources'
import { asc, eq } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Tx } from '../../../core/server/db/client'
import { team, user } from '../../../core/server/db/schema'
import type { Locale } from '../../../core/shared/locale'
import { localized } from '../../../core/shared/locale'
import { assertSubjectAccess } from '../../../transfer/server/services/sources'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'
import { leadsActivity, leadsContact, leadsStage } from '../db/schema'

/**
 * The founding teams' contacts in the subject access and the team package
 * (ADR 0021). Contacts are personal data of third parties: the subject
 * access only lists what a person entered, the team package everything.
 * Texts in the language of the caller (M7).
 */
const messages = localized({ de, en })
type Texts = ReturnType<typeof messages>['leads']

async function contactRows(db: Tx, where: SQL, locale: Locale) {
  const l = messages(locale).leads
  const creator = alias(user, 'creator')
  const rows = await db
    .select({
      contact: leadsContact,
      stage: leadsStage.name,
      teamName: team.name,
      createdBy: creator.name,
    })
    .from(leadsContact)
    .innerJoin(team, eq(team.id, leadsContact.teamId))
    .leftJoin(leadsStage, eq(leadsStage.id, leadsContact.stageId))
    .leftJoin(creator, eq(creator.id, leadsContact.createdBy))
    .where(where)
    .orderBy(asc(leadsContact.name), asc(leadsContact.id))
  return rows.map(({ contact, stage, teamName, createdBy }) => ({
    team: teamName,
    name: contact.name,
    company: contact.company,
    role: contact.role,
    email: contact.email,
    phone: contact.phone,
    kind: l.kinds[contact.kind],
    stage,
    notes: contact.notes,
    nextStep: contact.nextStep,
    nextStepOn: contact.nextStepOn,
    createdBy,
    createdAt: contact.createdAt.toISOString(),
  }))
}

async function activityRows(db: Tx, where: SQL, locale: Locale) {
  const l = messages(locale).leads
  const creator = alias(user, 'creator')
  const rows = await db
    .select({
      activity: leadsActivity,
      contact: leadsContact.name,
      teamName: team.name,
      createdBy: creator.name,
    })
    .from(leadsActivity)
    .innerJoin(leadsContact, eq(leadsContact.id, leadsActivity.contactId))
    .innerJoin(team, eq(team.id, leadsActivity.teamId))
    .leftJoin(creator, eq(creator.id, leadsActivity.createdBy))
    .where(where)
    .orderBy(asc(leadsActivity.happenedOn), asc(leadsActivity.id))
  return rows.map(({ activity, contact, teamName, createdBy }) => ({
    team: teamName,
    contact,
    kind: l.activityKinds[activity.kind],
    body: activity.body,
    happenedOn: activity.happenedOn,
    createdBy,
  }))
}

const contactColumns = (
  text: Texts['export'],
  withTeam: boolean,
  full: boolean,
): ExportTable['columns'] => {
  const t = text.contacts
  return [
    ...(withTeam ? [{ key: 'team', label: t.team }] : []),
    { key: 'name', label: t.name },
    { key: 'company', label: t.company },
    { key: 'role', label: t.role },
    ...(full
      ? [
          { key: 'email', label: t.email },
          { key: 'phone', label: t.phone },
        ]
      : []),
    { key: 'kind', label: t.kind },
    ...(full
      ? [
          { key: 'stage', label: t.stage },
          { key: 'notes', label: t.notes },
          { key: 'nextStep', label: t.nextStep },
          { key: 'nextStepOn', label: t.nextStepOn, type: 'date' as const },
          { key: 'createdBy', label: t.createdBy },
        ]
      : []),
    { key: 'createdAt', label: t.createdAt, type: 'datetime' as const },
  ]
}

const activityColumns = (
  text: Texts['export'],
  withTeam: boolean,
  full: boolean,
): ExportTable['columns'] => {
  const t = text.activities
  return [
    ...(withTeam ? [{ key: 'team', label: t.team }] : []),
    { key: 'contact', label: t.contact },
    { key: 'kind', label: t.kind },
    { key: 'body', label: t.body },
    { key: 'happenedOn', label: t.happenedOn, type: 'date' as const },
    ...(full ? [{ key: 'createdBy', label: t.createdBy }] : []),
  ]
}

export const leadsExportSource: ExportSource = {
  id: 'leads',
  moduleId: 'leads',
  subjectColumns: ['leads_contact.created_by', 'leads_activity.created_by'],
  async subject(db, ctx, subject) {
    assertSubjectAccess(ctx)
    const text = messages(ctx.locale).leads.export
    return {
      tables: [
        {
          id: 'leads.contacts',
          title: text.contacts.titleCreated,
          // The contacts' own details belong to them, not to the person asking.
          columns: contactColumns(text, true, false),
          rows: await contactRows(db, eq(leadsContact.createdBy, subject.userId), ctx.locale),
        },
        {
          id: 'leads.activities',
          title: text.activities.titleCreated,
          columns: activityColumns(text, true, false),
          rows: await activityRows(db, eq(leadsActivity.createdBy, subject.userId), ctx.locale),
        },
      ],
    }
  },
  async team(db, ctx, teamId) {
    if (!ctx.can('leads.contact.read', { teamId })) return { tables: [] }
    const stages = await db
      .select()
      .from(leadsStage)
      .where(eq(leadsStage.teamId, teamId))
      .orderBy(asc(leadsStage.position), asc(leadsStage.id))
    const text = messages(ctx.locale).leads.export
    return {
      tables: [
        {
          id: 'leads.stages',
          title: text.stages.title,
          columns: [
            { key: 'position', label: text.stages.position, type: 'number' },
            { key: 'name', label: text.stages.name },
          ],
          rows: stages.map((stage, index) => ({ position: index + 1, name: stage.name })),
        },
        {
          id: 'leads.contacts',
          title: text.contacts.title,
          columns: contactColumns(text, false, true),
          rows: await contactRows(db, eq(leadsContact.teamId, teamId), ctx.locale),
        },
        {
          id: 'leads.activities',
          title: text.activities.title,
          columns: activityColumns(text, false, true),
          rows: await activityRows(db, eq(leadsActivity.teamId, teamId), ctx.locale),
        },
      ],
    }
  },
}
