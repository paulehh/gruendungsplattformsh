import { asc, eq } from 'drizzle-orm'
import type { Database } from '../../../core/server/db/client'
import { task } from '../../../core/server/db/schema'
import type { SeedRefs } from '../../../core/server/db/seed'
import { daysFromNow, timeFromNow } from '../../../core/server/db/seed'
import { DEFAULT_DIMENSIONS } from '../../shared/default-model'
import { createDefaultModel } from '../services/model'
import {
  readinessAssessment,
  readinessDimension,
  readinessRating,
  readinessRound,
  readinessSuggestion,
} from './schema'

/** Levels in model order: customer, technology, business_model, ip, team, funding. */
type Levels = [number, number, number, number, number, number]

interface AssessmentSeed {
  levels: Levels
  status?: 'draft' | 'submitted'
  rationales?: string[]
  assessorId: string | undefined
}

interface RoundSeed {
  organizationId: string
  teamId: string
  modelId: string
  dimensionIds: string[]
  title: string
  startedDaysAgo: number
  closedDaysAgo: number | null
  self?: AssessmentSeed
  external?: AssessmentSeed
}

async function addRound(db: Database, seed: RoundSeed): Promise<string> {
  const [round] = await db
    .insert(readinessRound)
    .values({
      organizationId: seed.organizationId,
      teamId: seed.teamId,
      modelId: seed.modelId,
      title: seed.title,
      status: seed.closedDaysAgo === null ? 'open' : 'closed',
      startedAt: timeFromNow(-seed.startedDaysAgo),
      closedAt: seed.closedDaysAgo === null ? null : timeFromNow(-seed.closedDaysAgo),
    })
    .returning({ id: readinessRound.id })

  for (const kind of ['self', 'external'] as const) {
    const assessment = seed[kind]
    if (!assessment) continue
    const status = assessment.status ?? 'submitted'
    const submittedAt =
      status === 'submitted' ? timeFromNow(-(seed.closedDaysAgo ?? seed.startedDaysAgo - 1)) : null
    const [created] = await db
      .insert(readinessAssessment)
      .values({
        organizationId: seed.organizationId,
        roundId: round!.id,
        teamId: seed.teamId,
        kind,
        status,
        assessorId: assessment.assessorId,
        submittedAt,
      })
      .returning({ id: readinessAssessment.id })
    await db.insert(readinessRating).values(
      assessment.levels.map((level, index) => ({
        organizationId: seed.organizationId,
        assessmentId: created!.id,
        dimensionId: seed.dimensionIds[index]!,
        level,
        rationale:
          assessment.rationales?.[index] ??
          (kind === 'self'
            ? `Die Kriterien der Stufe ${level} sind aus unserer Sicht erfüllt.`
            : `Die Kriterien der Stufe ${level} sind nach den vorgelegten Unterlagen erfüllt.`),
        evidence: '',
      })),
    )
  }
  return round!.id
}

async function dimensionIdsOf(db: Database, modelId: string): Promise<string[]> {
  const rows = await db
    .select({ id: readinessDimension.id })
    .from(readinessDimension)
    .where(eq(readinessDimension.modelId, modelId))
    .orderBy(asc(readinessDimension.position))
  return rows.map((row) => row.id)
}

export async function seed(db: Database, refs: SeedRefs): Promise<void> {
  const nord = refs.nordstadt
  const sued = refs.suedhafen

  const nordModel = await createDefaultModel(db, nord.id)
  // Südhafen uses its own wording – proof that the model is configurable per organization.
  const suedModel = await createDefaultModel(db, sued.id, {
    name: 'Gründungsreife Südhafen',
    dimensions: DEFAULT_DIMENSIONS.map((dimension) =>
      dimension.key === 'ip'
        ? { ...dimension, name: 'Schutzrechte und Recht', shortName: 'IP & Recht' }
        : dimension,
    ),
  })
  const nordDims = await dimensionIdsOf(db, nordModel)
  const suedDims = await dimensionIdsOf(db, suedModel)
  const base = { organizationId: nord.id, modelId: nordModel, dimensionIds: nordDims }

  // --- SolarSense: two closed rounds and an open one waiting for the external assessment
  await addRound(db, {
    ...base,
    teamId: nord.teams.solarsense!,
    title: 'Bewertungsrunde 1',
    startedDaysAgo: 245,
    closedDaysAgo: 238,
    self: { levels: [3, 3, 2, 2, 3, 2], assessorId: nord.users.team },
    external: { levels: [2, 3, 2, 1, 3, 1], assessorId: nord.users.advisor },
  })
  const solarRound2 = await addRound(db, {
    ...base,
    teamId: nord.teams.solarsense!,
    title: 'Bewertungsrunde 2',
    startedDaysAgo: 118,
    closedDaysAgo: 110,
    self: {
      levels: [5, 4, 3, 2, 4, 2],
      assessorId: nord.users.team,
      rationales: [
        'Wir haben zwölf Gespräche mit Besitzer:innen von Balkon-Solaranlagen geführt; neun würden den Sensor kaufen. Auf der Warteliste stehen 40 Einträge.',
        'Der Sensor-Prototyp misst im Labor zuverlässig, die App zeigt die Daten live an.',
        'Das Canvas ist ausgefüllt; die Wechselrichter-Apps der Hersteller haben wir als Wettbewerb verglichen.',
        'Messverfahren und Markenname sind als mögliche Schutzgegenstände notiert.',
        'Die Rollen sind verteilt: Lena Vertrieb und Geschäftsführung, Tarek Technik.',
        'Die Kosten bis zum Feldtest sind grob kalkuliert.',
      ],
    },
    external: {
      levels: [3, 4, 3, 2, 4, 3],
      assessorId: nord.users.advisor,
      rationales: [
        'Die Gespräche sind ein guter Anfang, aber noch nicht systematisch ausgewertet. Es fehlen Interviews mit Hausverwaltungen als möglicher Käufergruppe. Die Warteliste zeigt Interesse, belegt aber noch kein bestätigtes Problem.',
        'Der Laborprototyp wurde überzeugend demonstriert.',
        'Markt und Wettbewerb sind plausibel beschrieben; die Preisannahmen sind noch ungeprüft.',
        'Die Schutzgegenstände sind benannt; die Klärung mit der Hochschule steht aus.',
        'Die Rollen sind klar; über Anteile wurde gesprochen.',
        'Passende Förderprogramme sind ausgewählt, ein Zeitplan für den Antrag liegt vor.',
      ],
    },
  })
  await addRound(db, {
    ...base,
    teamId: nord.teams.solarsense!,
    title: 'Bewertungsrunde 3',
    startedDaysAgo: 6,
    closedDaysAgo: null,
    self: {
      levels: [5, 5, 4, 3, 4, 4],
      assessorId: nord.users.team,
      rationales: [
        '18 Interviews sind ausgewertet. Unser primäres Segment sind Mieter:innen mit Balkonanlage. Drei Hausverwaltungen haben Absichtserklärungen unterschrieben.',
        'Der Feldtest läuft seit vier Wochen in drei Haushalten.',
        'Den Preis (Sensor plus Abo) haben wir in Gesprächen getestet; eine erste Kalkulation liegt vor.',
        'Die Erfindungsmeldung ist bei der Hochschule eingereicht.',
        'Unverändert; die Gesellschaftervereinbarung ist in Arbeit.',
        'Der Förderantrag ist eingereicht.',
      ],
    },
  })

  // --- Other teams, for a realistic overview
  await addRound(db, {
    ...base,
    teamId: nord.teams.greenloop!,
    title: 'Bewertungsrunde 1',
    startedDaysAgo: 66,
    closedDaysAgo: 60,
    self: { levels: [5, 4, 5, 2, 5, 4], assessorId: undefined },
    external: { levels: [5, 4, 4, 2, 5, 4], assessorId: nord.users.advisor },
  })
  await addRound(db, {
    ...base,
    teamId: nord.teams.aquasense!,
    title: 'Bewertungsrunde 1',
    startedDaysAgo: 35,
    closedDaysAgo: 30,
    self: { levels: [7, 7, 6, 5, 6, 6], assessorId: undefined },
    external: { levels: [6, 7, 6, 5, 6, 5], assessorId: nord.users.advisor2 },
  })
  await addRound(db, {
    organizationId: sued.id,
    modelId: suedModel,
    dimensionIds: suedDims,
    teamId: sued.teams.hafenlogik!,
    title: 'Bewertungsrunde 1',
    startedDaysAgo: 50,
    closedDaysAgo: 44,
    self: { levels: [3, 2, 3, 1, 2, 2], assessorId: sued.users.team },
    external: { levels: [3, 2, 2, 1, 2, 2], assessorId: sued.users.advisor },
  })

  // --- Suggestions from SolarSense round 2 in different states
  const [converted] = await db
    .insert(task)
    .values({
      organizationId: nord.id,
      teamId: nord.teams.solarsense!,
      title: 'Mindestens 15 Interviews sind ausgewertet',
      description: 'Kund:innen und Markt: Kriterium für Stufe 4 „Problem bestätigt“.',
      kind: 'task',
      audience: 'team',
      status: 'done',
      dueDate: daysFromNow(-40),
      sourceType: 'readiness_suggestion',
      createdBy: nord.users.advisor,
      completedAt: timeFromNow(-42),
    })
    .returning({ id: task.id })
  const suggestionBase = {
    organizationId: nord.id,
    teamId: nord.teams.solarsense!,
    roundId: solarRound2,
    createdBy: nord.users.advisor,
  }
  await db.insert(readinessSuggestion).values([
    {
      ...suggestionBase,
      dimensionId: nordDims[0]!,
      targetLevel: 4,
      source: 'rule',
      title: 'Mindestens 15 Interviews sind ausgewertet',
      description: 'Kund:innen und Markt: Kriterium für Stufe 4 „Problem bestätigt“.',
      status: 'converted',
      taskId: converted!.id,
    },
    {
      ...suggestionBase,
      dimensionId: nordDims[0]!,
      targetLevel: 4,
      source: 'rule',
      title: 'Nutzer:in, Käufer:in und Entscheider:in sind unterschieden',
      description:
        'Kund:innen und Markt: Kriterium für Stufe 4 „Problem bestätigt“. Bitte auch Hausverwaltungen betrachten.',
      status: 'approved',
    },
    {
      ...suggestionBase,
      dimensionId: nordDims[3]!,
      targetLevel: 3,
      source: 'rule',
      title: 'Eine Erfindungsmeldung bzw. Klärung mit der Hochschule ist erfolgt',
      description: 'Schutzrechte: Kriterium für Stufe 3 „Rechte geklärt“.',
      status: 'proposed',
    },
  ])
}
