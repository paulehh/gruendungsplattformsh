import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * AI features in the browser: streamed chat answers with cancel, the team
 * briefing of the advisory team, the semantic
 * search (indexing by the admin, hits with other wording in the knowledge
 * base) and the audit log. Runs with the demo model and the demo embedding –
 * no AI service is called.
 */
const ADMIN = 'admin@nordstadt.example'
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER = 'team@nordstadt.example' // Lena Hoffmann, SolarSense

const external: string[] = []
function watchRequests(page: Page, baseURL: string) {
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(baseURL) && !url.startsWith('data:') && !url.startsWith('blob:'))
      external.push(url)
  })
}

test.beforeEach(({ page, baseURL }) => watchRequests(page, baseURL!))
test.afterAll(() => expect(external).toEqual([]))

async function open(page: Page, path: string) {
  await page.goto(path)
  await hydrated(page)
}

test('admin indexes the knowledge base, founders find articles with other wording', async ({
  page,
}) => {
  await signIn(page, ADMIN)
  await open(page, '/admin/ki')
  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Semantische Suche' }) })
  // Pseudonymization before external calls is on by default (H10).
  await expect(
    page.getByLabel('Namen und Kontaktdaten vor externen Anfragen durch Platzhalter ersetzen'),
  ).toBeChecked()
  await expect(page.getByLabel('Verfahren für die semantische Suche')).toHaveValue('mock')
  await expect(
    page.getByRole('option', { name: 'Mistral API – nicht eingerichtet' }).last(),
  ).toBeDisabled()
  await expect(card.getByText(/^\d+ von \d+ Abschnitten/)).toBeVisible()
  await expectNoAxeViolations(page, 'AI settings with semantic search')

  await card.getByRole('button', { name: 'Jetzt indexieren' }).click()
  await expect(page.getByText('Die Indexierung wurde gestartet.', { exact: false })).toBeVisible()
  await expect(
    card.getByText(/^(\d+) von \1 Abschnitten der Wissensdatenbank sind indexiert\.$/),
  ).toBeVisible({
    timeout: 30_000,
  })
  // Every model call is in the audit log, also the indexing.
  await open(page, '/admin/ki')
  await expect(
    page.getByRole('cell', { name: 'Wissensdatenbank indexieren' }).first(),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Abmelden' }).click()
  await page.waitForURL('**/login')
  await signIn(page, FOUNDER)
  // "Patentanmeldung" appears in no article – the demo embedding matches it by spelling.
  await open(page, '/wissen?q=Patentanmeldung')
  await expect(
    page.getByText('Gesucht wurde nach den Begriffen und nach ähnlicher Bedeutung.'),
  ).toBeVisible()
  const hit = page.getByRole('listitem').filter({
    has: page.getByRole('link', { name: /^Schutzrechte im Überblick/ }),
  })
  await expect(hit.getByText('Gefunden über ähnliche Bedeutung', { exact: false })).toBeVisible()
  await expectNoAxeViolations(page, 'knowledge search with semantic hits')
})

test('founders see the answer while it is written and can stop it', async ({ page }) => {
  await signIn(page, FOUNDER)
  await open(page, '/assistent')
  await expectNoAxeViolations(page, 'assistant without conversation')

  const question = page.getByLabel('Deine Frage')
  const draft = page.getByTestId('draft')
  const log = page.getByRole('log', { name: 'Verlauf der Unterhaltung' })

  await question.fill('Wie bereite ich Kundeninterviews vor?')
  await page.getByRole('button', { name: 'Senden' }).click()
  // The question is stored and shown at once, the answer grows below it.
  await expect(log.getByText('Wie bereite ich Kundeninterviews vor?')).toBeVisible()
  await expect(question).toHaveValue('')
  await expect(draft.getByText('In der Wissensdatenbank finde ich', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Antwort abbrechen' })).toBeVisible()
  await expect(draft).toBeHidden({ timeout: 20_000 })
  await expect(
    log.getByText('In der Wissensdatenbank finde ich dazu Folgendes', { exact: false }),
  ).toBeVisible()
  await expect(log.getByRole('link', { name: /interview/i }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Antwort abbrechen' })).toBeHidden()
  await expectNoAxeViolations(page, 'assistant with a streamed answer')

  await question.fill('Welche Finanzierungsformen gibt es für uns?')
  await page.getByRole('button', { name: 'Senden' }).click()
  await expect(draft.getByText('In der Wissensdatenbank finde ich', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Antwort abbrechen' }).click()
  await expect(log.getByText('Antwort abgebrochen.')).toBeVisible()
  await expect(draft).toBeHidden()

  // The server kept the partial answer as well.
  await open(page, '/assistent')
  await page
    .getByRole('complementary', { name: 'Bisherige Unterhaltungen' })
    .getByRole('button', { name: /^Wie bereite ich Kundeninterviews vor\?/ })
    .click()
  await expect(log.getByText('Antwort abgebrochen.')).toBeVisible()
  await expect(log.getByText('Welche Finanzierungsformen gibt es für uns?')).toBeVisible()
})

test('the assistant cites funding calls from the news – founders only those of their team', async ({
  page,
}) => {
  const ask = async (text: string) => {
    await open(page, '/assistent')
    await page.getByLabel('Deine Frage').fill(text)
    await page.getByRole('button', { name: 'Senden' }).click()
    await expect(page.getByTestId('draft')).toBeHidden({ timeout: 20_000 })
    return page.getByRole('log', { name: 'Verlauf der Unterhaltung' })
  }
  const question = 'Gibt es ein Stipendium oder einen Accelerator für unser Gründungsvorhaben?'

  await signIn(page, ADVISOR)
  let log = await ask(question)
  const stipend = log.getByRole('link', { name: /Förderhinweis: Gründungsstipendium/ })
  await expect(stipend).toBeVisible()
  await expect(stipend).toHaveAttribute(
    'href',
    'https://foerderung.example/programme/gruendungsstipendium',
  )
  await expect(stipend).toHaveAttribute('target', '_blank')
  await expect(log.getByRole('link', { name: /Förderhinweis: Accelerator/ })).toBeVisible()
  await expectNoAxeViolations(page, 'assistant with funding calls')
  await page.getByRole('button', { name: 'Abmelden', exact: true }).click()
  await page.waitForURL('**/login')

  // SolarSense got the stipend forwarded, not the accelerator.
  await signIn(page, FOUNDER)
  log = await ask(question)
  await expect(log.getByRole('link', { name: /Förderhinweis: Gründungsstipendium/ })).toBeVisible()
  await expect(log.getByRole('link', { name: /Förderhinweis: Accelerator/ })).toHaveCount(0)
})

async function openTeam(page: Page, name: string) {
  await open(page, '/teams')
  await page
    .getByRole('table', { name: /Gründungsteams/ })
    .getByRole('link', { name })
    .click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await hydrated(page)
}

test('advisors prepare a consultation with the team briefing and keep it as a note', async ({
  page,
}) => {
  await signIn(page, ADVISOR)
  await openTeam(page, 'SolarSense')
  await page.getByRole('tab', { name: 'KI-Briefing' }).click()
  await expect(
    page.getByText(
      'Vom Team freigegeben: Reifegrad-Bewertungen, Aufgaben und Meilensteine, Beratungsgespräche.',
    ),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Noch kein Briefing' })).toBeVisible()
  await expectNoAxeViolations(page, 'team briefing before creating it')

  await page.getByRole('button', { name: 'Briefing erstellen' }).click()
  await expect(page.getByTestId('briefing-draft')).toBeVisible()
  const result = page.getByRole('article', { name: 'KI-Briefing' })
  await expect(result.getByRole('heading', { level: 2, name: 'Stand des Vorhabens' })).toBeVisible({
    timeout: 20_000,
  })
  await expect(result.getByRole('heading', { name: 'Vorschläge für das Gespräch' })).toBeVisible()
  await expect(page.getByText('Das Briefing ist fertig.')).toBeVisible()
  await expectNoAxeViolations(page, 'team briefing')

  await result.getByRole('button', { name: 'Als Notiz speichern' }).click()
  await expect(page.getByText('Das Briefing ist als interne Notiz gespeichert.')).toBeVisible()
  await page.getByRole('tab', { name: 'Notizen' }).click()
  await expect(page.getByText(/^KI-Briefing vom/).first()).toBeVisible()

  // Without the team's opt-in a model on the operator's infrastructure still
  // prepares the briefing for the advisory team (O4) and says what it used.
  await openTeam(page, 'MediTrack')
  await page.getByRole('tab', { name: 'KI-Briefing' }).click()
  await expect(page.getByText('Vom Team freigegeben: keine Bereiche.')).toBeVisible()
  await expect(page.getByText(/auch Bereiche, die das Team nicht freigegeben hat/)).toBeVisible()
  await page.getByRole('button', { name: 'Briefing erstellen' }).click()
  await expect(
    page
      .getByRole('article', { name: 'KI-Briefing' })
      .getByText(/^Ohne Freigabe des Teams verwendet/),
  ).toBeVisible({ timeout: 20_000 })
  await expectNoAxeViolations(page, 'team briefing without released data')
})
