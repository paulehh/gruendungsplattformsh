import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * AI features in the browser: the semantic search (indexing by the admin,
 * hits with other wording in the knowledge base) and the audit log. Runs with
 * the demo model and the demo embedding – no AI service is called.
 */
const ADMIN = 'admin@nordstadt.example'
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
