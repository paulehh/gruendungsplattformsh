// Relative imports: seeds run through tsx, which does not know `#layers`.
import type { Database } from '../../../core/server/db/client'
import type { SeedRefs } from '../../../core/server/db/seed'
import { daysFromNow } from '../../../core/server/db/seed'
import { newsItem, newsShare, newsSource } from './schema'

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000)

/**
 * Demo news: fictitious programmes on `.example` addresses. The sources are
 * paused, so a development server never contacts them; „Jetzt abrufen“ and
 * the browser test work with sources of their own. SolarSense already has a
 * forwarded hint, MediTrack none – the browser test forwards one to it.
 */
export async function seed(db: Database, refs: SeedRefs) {
  const n = refs.nordstadt
  const s = refs.suedhafen

  const [feed] = await db
    .insert(newsSource)
    .values([
      {
        organizationId: n.id,
        name: 'Förderdatenbank des Landes (Beispiel)',
        url: 'https://foerderung.example/feed.xml',
        kind: 'rss',
        active: false,
        createdBy: n.users.advisor,
        lastFetchedAt: daysAgo(1),
        lastStatus: 'ok',
      },
      {
        organizationId: n.id,
        name: 'Gründungswettbewerbe (Beispiel)',
        url: 'https://wettbewerbe.example/aktuell',
        kind: 'web',
        linkFilter: '/wettbewerb/',
        active: false,
        createdBy: n.users.advisor,
      },
    ])
    .returning({ id: newsSource.id })

  const items = await db
    .insert(newsItem)
    .values([
      {
        organizationId: n.id,
        sourceId: feed!.id,
        title: 'Innovationsgutschein für Gründungsteams aus Hochschulen',
        url: 'https://foerderung.example/programme/innovationsgutschein',
        excerpt:
          'Das Land fördert Machbarkeitsstudien und Prototypen von Gründungsteams aus Hochschulen mit bis zu 20.000 Euro. Anträge können laufend gestellt werden; der nächste Stichtag für die Bewertung ist angekündigt.',
        summary:
          'Gefördert werden Machbarkeitsstudien und Prototypen von Gründungsteams aus Hochschulen mit bis zu 20.000 Euro. Anträge sind laufend möglich; die Bewertung erfolgt zu festen Stichtagen.',
        summarizedAt: daysAgo(1),
        publishedAt: daysAgo(2),
        deadline: daysFromNow(120),
        status: 'new',
      },
      {
        organizationId: n.id,
        sourceId: feed!.id,
        title: 'Ideenwettbewerb Klima und Energie',
        url: 'https://foerderung.example/wettbewerbe/klima-energie',
        excerpt:
          'Gesucht werden Geschäftsideen, die Energie sparen oder erneuerbare Energien nutzbar machen. Teilnehmen können Teams in der Vorgründungsphase. Es winken Preisgelder und ein Coaching.',
        publishedAt: daysAgo(4),
        status: 'new',
      },
      {
        organizationId: n.id,
        sourceId: feed!.id,
        title: 'Gründungsstipendium für Teams aus der Wissenschaft: neue Antragsrunde',
        url: 'https://foerderung.example/programme/gruendungsstipendium',
        excerpt:
          'Das Stipendium sichert den Lebensunterhalt von Gründer:innen für bis zu zwölf Monate und übernimmt Sachausgaben.',
        summary:
          'Das Stipendium finanziert Gründer:innen aus Hochschulen bis zu zwölf Monate lang den Lebensunterhalt und übernimmt Sach- und Coachingausgaben. Voraussetzung ist ein Mentoring durch die Hochschule.',
        summarizedAt: daysAgo(10),
        publishedAt: daysAgo(12),
        deadline: daysFromNow(45),
        status: 'curated',
        curatedBy: n.users.advisor,
        curatedAt: daysAgo(9),
      },
      {
        organizationId: n.id,
        sourceId: feed!.id,
        title: 'Accelerator-Programm für digitale Gesundheit',
        url: 'https://foerderung.example/programme/accelerator-gesundheit',
        excerpt:
          'Sechs Monate Begleitung für Start-ups aus der digitalen Gesundheit: Zugang zu Kliniken, Regulatorik-Coaching und ein Demo Day.',
        summary:
          'Das Programm begleitet Start-ups aus der digitalen Gesundheit sechs Monate lang mit Zugang zu Kliniken, Coaching zu Zulassung und Regulatorik sowie einem Demo Day vor Investor:innen.',
        summarizedAt: daysAgo(6),
        publishedAt: daysAgo(7),
        deadline: daysFromNow(30),
        status: 'curated',
        curatedBy: n.users.advisor2,
        curatedAt: daysAgo(5),
      },
      {
        organizationId: n.id,
        sourceId: feed!.id,
        title: 'Förderaufruf Digitalisierung in der Landwirtschaft',
        url: 'https://foerderung.example/programme/agrar-digital',
        excerpt: 'Verbundprojekte von Unternehmen und Forschungseinrichtungen im Agrarbereich.',
        publishedAt: daysAgo(15),
        status: 'dismissed',
        summarizedAt: daysAgo(14),
      },
      {
        organizationId: s.id,
        title: 'Innovationspreis Hafenwirtschaft',
        url: 'https://hafen.example/innovationspreis',
        summary: 'Preis für Ideen rund um Logistik und Hafenwirtschaft.',
        summarizedAt: daysAgo(3),
        deadline: daysFromNow(60),
        status: 'curated',
        curatedBy: s.users.advisor,
        curatedAt: daysAgo(3),
        createdBy: s.users.advisor,
      },
    ])
    .returning({ id: newsItem.id, title: newsItem.title })

  const stipend = items.find((item) => item.title.startsWith('Gründungsstipendium'))!
  const harbour = items.find((item) => item.title.startsWith('Innovationspreis'))!
  await db.insert(newsShare).values([
    {
      organizationId: n.id,
      itemId: stipend.id,
      teamId: n.teams.solarsense!,
      note: 'Passt zu Ihrem Stand nach dem Prototyp – lassen Sie uns im nächsten Termin über den Antrag sprechen.',
      sharedBy: n.users.advisor,
      sharedAt: daysAgo(8),
    },
    {
      organizationId: s.id,
      itemId: harbour.id,
      teamId: s.teams.hafenlogik!,
      note: '',
      sharedBy: s.users.advisor,
      sharedAt: daysAgo(2),
    },
  ])
}
