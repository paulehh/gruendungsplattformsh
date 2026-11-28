// Relative imports: seeds run through tsx, which does not know `#layers`.
import type { Database } from '../../../core/server/db/client'
import type { SeedRefs } from '../../../core/server/db/seed'
import { daysFromNow } from '../../../core/server/db/seed'
import { ipDeadline, ipRight } from './schema'

/**
 * Demo rights: SolarSense has a filed patent with a priority year that runs
 * out soon, a trademark in preparation and an idea; HafenLogik (Südhafen)
 * has one right, so tenant isolation can be tried out. MediTrack has none –
 * that is where the browser test starts from scratch.
 */
export async function seed(db: Database, refs: SeedRefs) {
  const n = refs.nordstadt
  const s = refs.suedhafen

  const [patent, trademark] = await db
    .insert(ipRight)
    .values([
      {
        organizationId: n.id,
        teamId: n.teams.solarsense!,
        kind: 'patent',
        title: 'Verfahren zur Ertragsprognose für steckerfertige Solaranlagen',
        status: 'filed',
        applicant: 'Hochschule Nordstadt',
        office: 'DPMA',
        applicationNumber: '10 2026 104 512.3',
        filingDate: daysFromNow(-340),
        costsTotal: '1840.00',
        notes: 'Erfindungsmeldung über die Hochschule; Anmeldung durch die Patentverwertung.',
        ftoNotes:
          'Recherche im DEPATISnet: zwei ältere Patente zu Ertragsmessung an Wechselrichtern. Unser Verfahren nutzt Wetterprognosen und den Sensor am Modul – nach erster Einschätzung der Kanzlei keine Verletzung. Vor Markteintritt Gutachten einholen.',
        createdBy: n.users.team,
      },
      {
        organizationId: n.id,
        teamId: n.teams.solarsense!,
        kind: 'trademark',
        title: 'SolarSense (Wortmarke)',
        status: 'in_preparation',
        applicant: 'SolarSense (in Gründung)',
        office: 'DPMA',
        notes: 'Klassen 9 und 42 prüfen; Recherche nach ähnlichen Marken läuft.',
        createdBy: n.users.team,
      },
      {
        organizationId: n.id,
        teamId: n.teams.solarsense!,
        kind: 'design',
        title: 'Gehäuse des Sensors',
        status: 'idea',
        createdBy: n.users.tarek,
      },
      {
        organizationId: s.id,
        teamId: s.teams.hafenlogik!,
        kind: 'patent',
        title: 'Verfahren zur Stauplanung von Containern',
        status: 'published',
        office: 'EPA',
        applicationNumber: 'EP 26 712 345.6',
        filingDate: daysFromNow(-600),
      },
    ])
    .returning({ id: ipRight.id })

  await db.insert(ipDeadline).values([
    {
      organizationId: n.id,
      rightId: patent!.id,
      title: 'Prioritätsfrist für Nachanmeldungen (EP/PCT)',
      dueDate: daysFromNow(25),
      reminderDays: [60, 30, 7, 1],
      note: 'Entscheidung über Auslandsanmeldung mit der Beratung besprechen.',
      createdBy: n.users.team,
    },
    {
      organizationId: n.id,
      rightId: patent!.id,
      title: 'Stellungnahme zum Recherchebericht',
      dueDate: daysFromNow(9),
      reminderDays: [7, 1],
      createdBy: n.users.team,
    },
    {
      organizationId: n.id,
      rightId: patent!.id,
      title: 'Erfindungsmeldung an die Hochschule',
      dueDate: daysFromNow(-360),
      reminderDays: [],
      done: true,
      doneAt: new Date(Date.now() - 362 * 86_400_000),
      createdBy: n.users.team,
    },
    {
      organizationId: n.id,
      rightId: trademark!.id,
      title: 'Markenanmeldung einreichen',
      dueDate: daysFromNow(45),
      reminderDays: [14, 7],
      createdBy: n.users.team,
    },
  ])
}
