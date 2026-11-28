// Relative imports: seeds run through tsx, which does not know `#layers`.
import type { Database } from '../../../core/server/db/client'
import type { SeedRefs } from '../../../core/server/db/seed'
import { daysFromNow } from '../../../core/server/db/seed'
import { leadsActivity, leadsContact, leadsStage } from './schema'

/**
 * Demo contacts (fictitious people on `.example` addresses). SolarSense has a
 * pipeline with contacts and activities; MediTrack has neither – the browser
 * test sets it up. Südhafen gets one contact for the tenant separation tests.
 */
export async function seed(db: Database, refs: SeedRefs) {
  const n = refs.nordstadt
  const s = refs.suedhafen
  const solarsense = n.teams.solarsense!

  const stages = await db
    .insert(leadsStage)
    .values(
      ['Recherche', 'Erstkontakt', 'Im Gespräch', 'Angebot', 'Gewonnen', 'Kein Interesse'].map(
        (name, position) => ({ organizationId: n.id, teamId: solarsense, name, position }),
      ),
    )
    .returning({ id: leadsStage.id, name: leadsStage.name })
  const stage = (name: string) => stages.find((entry) => entry.name === name)!.id

  const base = { organizationId: n.id, teamId: solarsense, createdBy: n.users.team }
  const contacts = await db
    .insert(leadsContact)
    .values([
      {
        ...base,
        name: 'Miriam Engel',
        company: 'Stadtwerke Nordstadt',
        role: 'Leitung Innovation',
        email: 'm.engel@stadtwerke-nordstadt.example',
        phone: '+49 431 555 0101',
        kind: 'partner',
        stageId: stage('Im Gespräch'),
        position: 0,
        notes:
          'Interesse an einer gemeinsamen Aktion für Mieter:innen. Datenschutz der Messwerte ist ihr wichtig.',
        nextStep: 'Konzept für Pilot mit 20 Haushalten schicken',
        nextStepOn: daysFromNow(5),
      },
      {
        ...base,
        name: 'Holger Brandt',
        company: 'Balkonkraft GmbH',
        role: 'Einkauf',
        email: 'einkauf@balkonkraft.example',
        kind: 'customer',
        stageId: stage('Angebot'),
        position: 0,
        nextStep: 'Nachfassen zum Angebot über 500 Sensoren',
        nextStepOn: daysFromNow(-2),
      },
      {
        ...base,
        name: 'Dr. Aylin Kaya',
        company: 'Nordlicht Business Angels',
        role: 'Business Angel',
        email: 'kaya@nordlicht-angels.example',
        kind: 'investor',
        stageId: stage('Erstkontakt'),
        position: 0,
        nextStep: 'Pitch-Deck nach dem Prototyp-Test schicken',
        nextStepOn: daysFromNow(21),
      },
      {
        ...base,
        name: 'Verbraucherzentrale Nordstadt',
        company: 'Verbraucherzentrale Nordstadt',
        kind: 'partner',
        stageId: stage('Recherche'),
        position: 0,
        notes: 'Möglicher Partner für eine unabhängige Bewertung der Ertragsprognosen.',
      },
      {
        ...base,
        name: 'Jan Lorenz',
        company: 'Solarverein Nordstadt e. V.',
        role: 'Vorstand',
        phone: '0431 555 0177',
        kind: 'customer',
        stageId: stage('Gewonnen'),
        position: 0,
        notes: 'Bestellt 30 Sensoren für die Mitglieder, Lieferung nach der Pilotphase.',
      },
      {
        ...base,
        name: 'Petra Wolff',
        company: 'Hausverwaltung Wolff',
        kind: 'customer',
        notes: 'Auf der Messe kennengelernt, noch nicht eingeordnet.',
      },
      {
        organizationId: s.id,
        teamId: s.teams.hafenlogik!,
        createdBy: s.users.team,
        name: 'Ole Hansen',
        company: 'Hafenspedition Süd',
        kind: 'customer',
        nextStep: 'Termin für eine Vorführung',
        nextStepOn: daysFromNow(3),
      },
    ])
    .returning({ id: leadsContact.id, name: leadsContact.name })
  const contact = (name: string) => contacts.find((entry) => entry.name === name)!.id

  await db.insert(leadsActivity).values([
    {
      ...base,
      contactId: contact('Miriam Engel'),
      kind: 'meeting',
      body: 'Termin bei den Stadtwerken: Prototyp gezeigt, Interesse an Pilot mit Mieter:innen.',
      happenedOn: daysFromNow(-6),
    },
    {
      ...base,
      contactId: contact('Miriam Engel'),
      kind: 'call',
      body: 'Erstes Telefonat, Termin vereinbart.',
      happenedOn: daysFromNow(-20),
    },
    {
      ...base,
      contactId: contact('Holger Brandt'),
      kind: 'email',
      body: 'Angebot über 500 Sensoren mit Staffelpreisen verschickt.',
      happenedOn: daysFromNow(-9),
    },
    {
      ...base,
      contactId: contact('Jan Lorenz'),
      kind: 'note',
      body: 'Sammelbestellung bestätigt.',
      happenedOn: daysFromNow(-3),
      createdBy: n.users.tarek,
    },
  ])
}
