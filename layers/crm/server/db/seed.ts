import { eq } from 'drizzle-orm'
// Relative imports: seeds run through tsx, which does not know `#layers`.
import type { Database } from '../../../core/server/db/client'
import { task } from '../../../core/server/db/schema'
import type { SeedRefs } from '../../../core/server/db/seed'
import { daysFromNow, timeFromNow } from '../../../core/server/db/seed'
import { crmAppointment, crmConsultationRequest, crmNote, crmNoteLink } from './schema'

/** Demo data of the CRM: notes, appointments and one open consultation request. */
export async function seed(db: Database, refs: SeedRefs): Promise<void> {
  const n = refs.nordstadt
  const s = refs.suedhafen

  const [firstMeeting] = await db
    .insert(crmNote)
    .values([
      {
        organizationId: n.id,
        teamId: n.teams.solarsense!,
        authorId: n.users.advisor,
        body: 'Erstgespräch: Das Team ist gut eingespielt. Der technische Prototyp ist weiter als das Geschäftsmodell – Schwerpunkt der nächsten Wochen sind Kundeninterviews.',
        createdAt: timeFromNow(-20, 11),
      },
      {
        organizationId: n.id,
        teamId: n.teams.solarsense!,
        authorId: n.users.advisor2,
        body: 'Förderoptionen besprochen. Mentor:in an der Hochschule ist noch offen – bis zum nächsten Termin klären.',
        createdAt: timeFromNow(-6, 15, 30),
      },
      {
        organizationId: n.id,
        teamId: n.teams.meditrack!,
        authorId: n.users.advisor,
        body: 'Sophie gründet aktuell allein. Themen Mitgründer:in und Datenschutz bei Gesundheitsdaten früh ansprechen.',
        createdAt: timeFromNow(-14, 12),
      },
      {
        organizationId: n.id,
        teamId: n.teams.greenloop!,
        authorId: n.users.advisor,
        body: 'Pilot mit zwei Händler:innen läuft. Nächster Schritt: Preismodell für Pfand und Rücknahme.',
        createdAt: timeFromNow(-3, 9, 30),
      },
      {
        organizationId: s.id,
        teamId: s.teams.hafenlogik!,
        authorId: s.users.advisor,
        body: 'Kontakt zum Hafenbetrieb besteht über die Abschlussarbeit. Pilotvereinbarung vorbereiten.',
        createdAt: timeFromNow(-5, 10),
      },
    ])
    .returning({ id: crmNote.id })

  // The protocol of the first meeting lives in the Nextcloud (N1).
  await db.insert(crmNoteLink).values({
    organizationId: n.id,
    noteId: firstMeeting!.id,
    title: 'Gesprächsprotokoll Erstgespräch',
    url: 'https://cloud.nordstadt.example/s/protokoll-erstgespraech',
    createdBy: n.users.advisor,
  })

  await db.insert(crmAppointment).values([
    {
      organizationId: n.id,
      teamId: n.teams.solarsense,
      title: 'Beratungsgespräch: Ergebnisse der Kundeninterviews',
      description: 'Bitte die Interview-Notizen und die drei wichtigsten Erkenntnisse mitbringen.',
      kind: 'consultation',
      startsAt: timeFromNow(3, 10),
      endsAt: timeFromNow(3, 11),
      location: 'Gründungszentrum, Raum 2.14',
      createdBy: n.users.advisor,
    },
    {
      organizationId: n.id,
      teamId: n.teams.solarsense,
      title: 'Interne Fallbesprechung SolarSense',
      description: 'Vorbereitung des Beratungsgesprächs im Beratungsteam.',
      kind: 'consultation',
      startsAt: timeFromNow(2, 14),
      endsAt: timeFromNow(2, 14, 30),
      visibleToTeam: false,
      createdBy: n.users.advisor,
    },
    {
      organizationId: n.id,
      teamId: n.teams.solarsense,
      title: 'Frist: Ideenpapier für den Förderantrag',
      kind: 'deadline',
      startsAt: timeFromNow(21, 12),
      createdBy: n.users.advisor,
    },
    {
      organizationId: n.id,
      teamId: n.teams.meditrack,
      title: 'Beratungsgespräch: Geschäftsmodell',
      kind: 'consultation',
      startsAt: timeFromNow(6, 15),
      endsAt: timeFromNow(6, 16),
      location: 'Videokonferenz',
      createdBy: n.users.advisor,
    },
    {
      organizationId: n.id,
      teamId: n.teams.meditrack,
      title: 'Erstgespräch',
      kind: 'consultation',
      startsAt: timeFromNow(-14, 11),
      endsAt: timeFromNow(-14, 12),
      location: 'Gründungszentrum, Raum 2.14',
      createdBy: n.users.advisor,
    },
    {
      organizationId: n.id,
      teamId: n.teams.greenloop,
      title: 'Pitch-Training',
      kind: 'event',
      startsAt: timeFromNow(12, 16),
      endsAt: timeFromNow(12, 18),
      location: 'Campus Nordstadt, Hörsaal 3',
      createdBy: n.users.advisor2,
    },
    {
      organizationId: n.id,
      teamId: null,
      title: 'Jour fixe Beratungsteam',
      kind: 'event',
      startsAt: timeFromNow(1, 9),
      endsAt: timeFromNow(1, 9, 30),
      visibleToTeam: false,
      createdBy: n.users.advisor,
    },
    {
      organizationId: s.id,
      teamId: s.teams.hafenlogik,
      title: 'Beratungsgespräch: Pilotkunde',
      kind: 'consultation',
      startsAt: timeFromNow(5, 13),
      endsAt: timeFromNow(5, 14),
      location: 'Startup Service, Kaistraße 12',
      createdBy: s.users.advisor,
    },
  ])

  // One open request of a founder, paired with a task for the advisory team.
  const summary =
    'Wir verarbeiten Gesundheitsdaten von Angehörigen und sind unsicher, welche rechtlichen Anforderungen für uns gelten. Können wir dazu ein Gespräch vereinbaren?'
  const [request] = await db
    .insert(crmConsultationRequest)
    .values({
      organizationId: n.id,
      teamId: n.teams.meditrack!,
      requestedBy: n.users.team2,
      source: 'manual',
      reason: 'legal',
      summary,
      createdAt: timeFromNow(-1, 16, 45),
    })
    .returning({ id: crmConsultationRequest.id })
  const [linked] = await db
    .insert(task)
    .values({
      organizationId: n.id,
      teamId: n.teams.meditrack,
      title: 'Gesprächsanfrage: MediTrack',
      description: summary,
      kind: 'consultation',
      audience: 'advisors',
      dueDate: daysFromNow(2),
      sourceType: 'manual',
      sourceId: request!.id,
      createdBy: n.users.team2,
    })
    .returning({ id: task.id })
  await db
    .update(crmConsultationRequest)
    .set({ taskId: linked!.id })
    .where(eq(crmConsultationRequest.id, request!.id))
}
