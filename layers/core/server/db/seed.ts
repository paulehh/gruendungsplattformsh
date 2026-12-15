import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../shared/demo'
import type { Role } from '../../shared/policy'
import { createUserWithPassword, findUserByEmail } from '../services/users'
import type { Database } from './client'
import {
  membership,
  organization,
  organizationBranding,
  link,
  task,
  team,
  teamMember,
  teamPhase,
  university,
} from './schema'

/** Ids created by the core seed; later seeds (readiness, crm, …) build on them. */
export interface SeedOrg {
  id: string
  name: string
  users: Record<string, string>
  teams: Record<string, string>
  phases: string[]
}
export interface SeedRefs {
  nordstadt: SeedOrg
  suedhafen: SeedOrg
}

/** Calendar date relative to today (`YYYY-MM-DD`), so demo data never looks stale. */
export function daysFromNow(days: number): string {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function timeFromNow(days: number, hour = 10, minute = 0): Date {
  const date = new Date()
  date.setDate(date.getDate() + days)
  date.setHours(hour, minute, 0, 0)
  return date
}

interface OrgSeed {
  key: keyof SeedRefs
  slug: string
  name: string
  primaryColor: string | null
  imprint: string
  privacyPolicy: string
  phases: string[]
  universities: Array<{ key: string; name: string; city: string; isHome?: boolean }>
  /** Users beyond the demo accounts (no entry on the login page). */
  extraUsers: Array<{ key: string; email: string; name: string; role: Role }>
  teams: Array<{
    key: string
    name: string
    tagline: string
    description: string
    university: string
    phase: number
    members: Array<{ user: string; position: string }>
  }>
}

const LEGAL_NOTE =
  '\n\n*Dies ist ein Beispieltext der Demo-Installation und kein rechtsgültiger Text.*'

const ORGS: OrgSeed[] = [
  {
    key: 'nordstadt',
    slug: 'nordstadt',
    name: 'Gründungszentrum Nordstadt',
    primaryColor: null,
    imprint: `## Gründungszentrum Nordstadt\n\nHochschule Nordstadt\nCampusallee 1\n20000 Nordstadt\n\nE-Mail: gruendung@nordstadt.example${LEGAL_NOTE}`,
    privacyPolicy: `## Datenschutzerklärung\n\nWir verarbeiten personenbezogene Daten ausschließlich zur Gründungsberatung. Es werden keine Daten an Dritte übermittelt und keine externen Dienste im Browser geladen.${LEGAL_NOTE}`,
    phases: [
      'Erstkontakt',
      'Ideenschärfung',
      'Konzept & Validierung',
      'Gründungsvorbereitung',
      'Gegründet',
      'Alumni',
    ],
    universities: [
      { key: 'home', name: 'Hochschule Nordstadt', city: 'Nordstadt', isHome: true },
      { key: 'west', name: 'Fachhochschule Westküste', city: 'Heide' },
      { key: 'kunst', name: 'Kunsthochschule Nordstadt', city: 'Nordstadt' },
    ],
    extraUsers: [
      { key: 'tarek', email: 'tarek@nordstadt.example', name: 'Tarek Yilmaz', role: 'founder' },
      {
        key: 'advisor2',
        email: 'miriam@nordstadt.example',
        name: 'Miriam Schulte',
        role: 'advisor',
      },
    ],
    teams: [
      {
        key: 'solarsense',
        name: 'SolarSense',
        tagline: 'Ertragsprognosen für Balkon-Solaranlagen per Sensor und App',
        description:
          'SolarSense entwickelt einen Stecksensor mit App, der den Ertrag von Balkon-Solaranlagen misst, mit Wetterdaten abgleicht und Optimierungstipps gibt.',
        university: 'home',
        phase: 2,
        members: [
          { user: 'team', position: 'Geschäftsführung, Vertrieb' },
          { user: 'tarek', position: 'Technik' },
        ],
      },
      {
        key: 'meditrack',
        name: 'MediTrack',
        tagline: 'Digitale Medikationspläne für pflegende Angehörige',
        description:
          'MediTrack hilft pflegenden Angehörigen, Medikationspläne mehrerer Personen im Blick zu behalten und Wechselwirkungen mit der Apotheke abzuklären.',
        university: 'home',
        phase: 1,
        members: [{ user: 'team2', position: 'Gründerin' }],
      },
      {
        key: 'greenloop',
        name: 'GreenLoop',
        tagline: 'Mehrweg-Versandverpackungen für den lokalen Onlinehandel',
        description: 'Pfandbasierte Versandtaschen mit Rücknahme über Paketshops in der Region.',
        university: 'west',
        phase: 3,
        members: [{ user: 'jana', position: 'Gründerin' }],
      },
      {
        key: 'linguabridge',
        name: 'LinguaBridge',
        tagline: 'Verständliche Behördenbriefe in 12 Sprachen',
        description: 'Übersetzt und erklärt Behördenschreiben in einfacher Sprache.',
        university: 'kunst',
        phase: 0,
        members: [],
      },
      {
        key: 'aquasense',
        name: 'AquaSense',
        tagline: 'Sensorik für Trinkwasserqualität in Mietshäusern',
        description: 'Nachrüstbare Sensoren erkennen Legionellen-Risiken frühzeitig.',
        university: 'home',
        phase: 4,
        members: [],
      },
    ],
  },
  {
    key: 'suedhafen',
    slug: 'suedhafen',
    name: 'Startup Service Südhafen',
    primaryColor: '#0b6b5c',
    imprint: `## Startup Service Südhafen\n\nUniversität Südhafen\nKaistraße 12\n80000 Südhafen\n\nE-Mail: startup@suedhafen.example${LEGAL_NOTE}`,
    privacyPolicy: `## Datenschutzerklärung\n\nDer Startup Service Südhafen verarbeitet Daten nur zur Betreuung der Gründungsvorhaben.${LEGAL_NOTE}`,
    phases: ['Orientierung', 'Validierung', 'Umsetzung', 'Wachstum'],
    universities: [{ key: 'home', name: 'Universität Südhafen', city: 'Südhafen', isHome: true }],
    // Jana Krüger is also a founder in Nordstadt (organization switch, I7).
    extraUsers: [
      { key: 'jana', email: 'jana@verbund.example', name: 'Jana Krüger', role: 'founder' },
    ],
    teams: [
      {
        key: 'hafenlogik',
        name: 'HafenLogik',
        tagline: 'Slot-Planung für Binnenhäfen',
        description:
          'Software, die Liegeplätze und Kranzeiten in Binnenhäfen vorausschauend plant.',
        university: 'home',
        phase: 1,
        members: [{ user: 'team', position: 'Gründer' }],
      },
      {
        key: 'bytebaeckerei',
        name: 'ByteBäckerei',
        tagline: 'Bestellprognosen für Handwerksbäckereien',
        description:
          'Prognosen auf Basis von Wetter, Wochentag und Veranstaltungen senken Retouren.',
        university: 'home',
        phase: 0,
        members: [{ user: 'jana', position: 'Mitgründerin' }],
      },
    ],
  },
]

/** Local part of a demo e-mail is the user key: admin@… → `admin`, beratung@… → `advisor`. */
function demoKey(email: string): string {
  const local = email.split('@')[0]!
  return local === 'beratung' ? 'advisor' : local
}

export async function seedCore(db: Database): Promise<SeedRefs> {
  const refs = {} as SeedRefs

  for (const seed of ORGS) {
    const [org] = await db
      .insert(organization)
      .values({ slug: seed.slug, name: seed.name })
      .returning({ id: organization.id })
    const organizationId = org!.id

    await db.insert(organizationBranding).values({
      organizationId,
      primaryColor: seed.primaryColor,
      imprint: seed.imprint,
      privacyPolicy: seed.privacyPolicy,
    })

    const users: Record<string, string> = {}
    const accounts = [
      ...DEMO_ACCOUNTS.filter((account) => account.organization === seed.name).map((account) => ({
        key: demoKey(account.email),
        email: account.email,
        name: account.name,
        role: account.role,
      })),
      ...seed.extraUsers,
    ]
    for (const account of accounts) {
      // A person may belong to both organizations (organization switch, I7).
      const created =
        (await findUserByEmail(db, account.email)) ??
        (await createUserWithPassword(db, { ...account, password: DEMO_PASSWORD }))
      users[account.key] = created.id
      await db.insert(membership).values({ organizationId, userId: created.id, role: account.role })
    }

    const universities: Record<string, string> = {}
    for (const uni of seed.universities) {
      const [row] = await db
        .insert(university)
        .values({ organizationId, name: uni.name, city: uni.city, isHome: uni.isHome ?? false })
        .returning({ id: university.id })
      universities[uni.key] = row!.id
    }

    const phases = (
      await db
        .insert(teamPhase)
        .values(seed.phases.map((name, position) => ({ organizationId, name, position })))
        .returning({ id: teamPhase.id, position: teamPhase.position })
    )
      .sort((a, b) => a.position - b.position)
      .map((phase) => phase.id)

    const teams: Record<string, string> = {}
    for (const [index, item] of seed.teams.entries()) {
      const [row] = await db
        .insert(team)
        .values({
          organizationId,
          name: item.name,
          tagline: item.tagline,
          description: item.description,
          universityId: universities[item.university],
          phaseId: phases[item.phase],
          phasePosition: index,
          leadAdvisorId: users.advisor,
        })
        .returning({ id: team.id })
      teams[item.key] = row!.id
      for (const member of item.members) {
        await db.insert(teamMember).values({
          organizationId,
          teamId: row!.id,
          userId: users[member.user]!,
          position: member.position,
        })
      }
    }

    refs[seed.key] = { id: organizationId, name: seed.name, users, teams, phases }
  }

  const n = refs.nordstadt
  const [interviews] = await db
    .insert(task)
    .values([
      {
        organizationId: n.id,
        teamId: n.teams.solarsense,
        title: 'Zehn Interviews mit Balkon-Solar-Besitzer:innen führen',
        description: 'Leitfaden aus der Wissensdatenbank nutzen und Kernaussagen dokumentieren.',
        kind: 'task',
        audience: 'team',
        status: 'in_progress',
        dueDate: daysFromNow(9),
        createdBy: n.users.advisor,
      },
      {
        organizationId: n.id,
        teamId: n.teams.solarsense,
        title: 'Funktionsprototyp des Sensors im Feldtest',
        description: 'Drei Testhaushalte über mindestens vier Wochen.',
        kind: 'milestone',
        audience: 'team',
        status: 'open',
        dueDate: daysFromNow(45),
        createdBy: n.users.advisor,
      },
      {
        organizationId: n.id,
        teamId: n.teams.solarsense,
        title: 'EXIST-Antrag: Ideenpapier gegenlesen',
        description: 'Interne Vorbereitung für das nächste Beratungsgespräch.',
        kind: 'task',
        audience: 'advisors',
        status: 'open',
        dueDate: daysFromNow(5),
        createdBy: n.users.advisor,
      },
      {
        organizationId: n.id,
        teamId: n.teams.meditrack,
        title: 'Problemhypothese schriftlich festhalten',
        description: '',
        kind: 'task',
        audience: 'team',
        status: 'open',
        dueDate: daysFromNow(-3),
        createdBy: n.users.advisor,
      },
    ])
    .returning({ id: task.id })

  // Links to files elsewhere (N1); `.example` addresses lead nowhere.
  await db.insert(link).values([
    {
      organizationId: n.id,
      teamId: n.teams.solarsense,
      title: 'Gemeinsamer Ordner in der Nextcloud',
      url: 'https://cloud.nordstadt.example/s/solarsense-team',
      createdBy: n.users.advisor,
    },
    {
      organizationId: n.id,
      taskId: interviews!.id,
      title: 'Interviewleitfaden',
      url: 'https://cloud.nordstadt.example/s/interviewleitfaden',
      createdBy: n.users.advisor,
    },
  ])

  const s = refs.suedhafen
  await db.insert(task).values({
    organizationId: s.id,
    teamId: s.teams.hafenlogik,
    title: 'Pilotgespräch mit Hafenbetrieb vorbereiten',
    description: '',
    kind: 'task',
    audience: 'team',
    status: 'open',
    dueDate: daysFromNow(14),
    createdBy: s.users.advisor,
  })

  return refs
}
