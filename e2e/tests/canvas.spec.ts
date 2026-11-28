import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Business Model Canvas: a team creates and fills its canvas (with the
 * keyboard alternative to drag and drop), keeps versions, and works on it
 * together in real time while the advisory team reads and comments.
 */
const FOUNDER = 'team2@nordstadt.example' // Sophie Brandt, MediTrack (no canvas in the seed)
const SOLAR_FOUNDER = 'team@nordstadt.example' // Lena Hoffmann, SolarSense
const ADVISOR = 'beratung@nordstadt.example'

const external: string[] = []
function watchRequests(page: Page, baseURL: string) {
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(baseURL) && !url.startsWith('data:') && !url.startsWith('blob:'))
      external.push(url)
  })
}

test.beforeEach(({ page, baseURL }) => watchRequests(page, baseURL!))

async function addNotes(page: Page, field: string, texts: string[]) {
  await page.getByRole('button', { name: `Notiz hinzufügen zu ${field}` }).click()
  const box = page.getByLabel(`Neue Notiz in ${field}`)
  for (const text of texts) {
    await box.fill(text)
    await box.press('Enter')
    await expect(page.getByRole('list', { name: `Notizen in ${field}` })).toContainText(text)
  }
  await page.getByRole('button', { name: 'Fertig', exact: true }).click()
}

const live = (page: Page) => page.getByRole('status').filter({ hasText: 'Live verbunden' })

test('team creates its canvas, moves a note without dragging and restores a version', async ({
  page,
}) => {
  await signIn(page, FOUNDER)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Business Model Canvas' })
    .click()
  // Founders with one team land directly on their canvas.
  await expect(page).toHaveURL(/\/canvas\/[0-9a-f-]{36}$/)
  await hydrated(page)
  await expect(page.getByRole('heading', { name: 'Noch kein Business Model Canvas' })).toBeVisible()
  await expectNoAxeViolations(page, 'canvas empty state')
  await page.getByRole('button', { name: 'Canvas anlegen' }).click()
  await expect(page.getByText('Canvas angelegt.')).toBeVisible()
  await expect(live(page)).toBeVisible()

  await addNotes(page, 'Kundensegmente', ['Pflegeheime', 'Ambulante Pflegedienste'])
  await addNotes(page, 'Wertangebote', ['Weniger Dokumentationsaufwand'])
  await expectNoAxeViolations(page, 'canvas with notes')

  // Keyboard alternative to drag and drop (WCAG 2.5.7): move via the dialog.
  await page.getByRole('button', { name: 'Notiz bearbeiten: Ambulante Pflegedienste' }).click()
  const dialog = page.getByRole('dialog', { name: 'Notiz bearbeiten' })
  await dialog.getByLabel('Feld', { exact: true }).selectOption({ label: 'Kanäle' })
  await expectNoAxeViolations(page, 'note dialog')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('list', { name: 'Notizen in Kanäle' })).toContainText(
    'Ambulante Pflegedienste',
  )
  await expect(page.getByRole('list', { name: 'Notizen in Kundensegmente' })).not.toContainText(
    'Ambulante Pflegedienste',
  )

  // Save a version, change the canvas, compare, restore.
  await page.getByRole('button', { name: 'Version speichern' }).click()
  const versionDialog = page.getByRole('dialog', { name: 'Version speichern' })
  await versionDialog.getByLabel('Name der Version').fill('Erste Skizze')
  await versionDialog.getByRole('button', { name: 'Version speichern' }).click()
  await expect(page.getByText('Version „Erste Skizze“ gespeichert.')).toBeVisible()

  await addNotes(page, 'Kostenstruktur', ['Zertifizierung als Medizinprodukt'])
  // Realtime edits are saved shortly after the change.
  await page.waitForTimeout(1500)

  await page.getByRole('link', { name: 'Versionen', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Versionen' })).toBeVisible()
  await hydrated(page)
  await expect(page.getByRole('row', { name: /Erste Skizze/ })).toBeVisible()
  await page.getByRole('button', { name: /^Version „Erste Skizze“ vom .* vergleichen$/ }).click()
  await expect(page.getByText(/1 neu, 0 entfernt, 0 geändert, 0 verschoben/)).toBeVisible()
  await expectNoAxeViolations(page, 'versions and comparison')

  page.once('dialog', (confirm) => void confirm.accept())
  await page
    .getByRole('button', { name: /^Version „Erste Skizze“ vom .* wiederherstellen$/ })
    .click()
  await expect(page).toHaveURL(/\/canvas\/[0-9a-f-]{36}$/)
  await hydrated(page)
  await expect(page.getByRole('list', { name: 'Notizen in Kanäle' })).toContainText(
    'Ambulante Pflegedienste',
  )
  await expect(page.getByText('Zertifizierung als Medizinprodukt')).toHaveCount(0)
})

test('team and advisory team work on the canvas at the same time', async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page, SOLAR_FOUNDER)
  await page.goto('/canvas')
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Business Model Canvas' })).toBeVisible()
  const canvasUrl = new URL(page.url()).pathname
  await expect(live(page)).toBeVisible()

  const advisorContext = await browser.newContext()
  const advisor = await advisorContext.newPage()
  watchRequests(advisor, baseURL!)
  await signIn(advisor, ADVISOR)
  await advisor.goto(canvasUrl)
  await hydrated(advisor)
  await expect(advisor.getByText('Ansicht für das Beratungsteam')).toBeVisible()
  await expect(live(advisor)).toContainText('Änderungen des Teams erscheinen hier sofort')
  await expect(advisor.getByText(/Ebenfalls geöffnet von Lena Hoffmann/)).toBeVisible()
  await expect(page.getByText(/Ebenfalls geöffnet von Jonas Petersen/)).toBeVisible()
  // Read only: no way to add notes.
  await expect(advisor.getByRole('button', { name: /^Notiz hinzufügen/ })).toHaveCount(0)
  await expectNoAxeViolations(advisor, 'canvas for the advisory team')

  // The team writes – the advisory team sees it without reloading.
  await addNotes(page, 'Kanäle', ['Fachmesse Intersolar'])
  await expect(advisor.getByRole('list', { name: 'Notizen in Kanäle' })).toContainText(
    'Fachmesse Intersolar',
  )

  // The advisory team comments – the team's button updates without reloading.
  await advisor.getByRole('button', { name: 'Kommentieren zu Kanäle' }).click()
  const commentDialog = advisor.getByRole('dialog', { name: 'Kommentare zu Kanäle' })
  await commentDialog.getByLabel('Neuer Kommentar').fill('Welche Messe hat Ihre Zielgruppe?')
  await commentDialog.getByRole('button', { name: 'Kommentar speichern' }).click()
  await expect(advisor.getByText('Kommentar gespeichert.')).toBeVisible()
  await expectNoAxeViolations(advisor, 'comment dialog')

  await page.getByRole('button', { name: 'Kommentare: 1 offen zu Kanäle' }).click()
  const teamDialog = page.getByRole('dialog', { name: 'Kommentare zu Kanäle' })
  await expect(teamDialog.getByText('Welche Messe hat Ihre Zielgruppe?')).toBeVisible()
  await teamDialog.getByRole('button', { name: 'Als erledigt markieren' }).click()
  await expect(page.getByText('Kommentar als erledigt markiert.')).toBeVisible()
  // … and the advisory team sees that without reloading.
  await expect(commentDialog.getByText(/^Erledigt am .* von Lena Hoffmann$/)).toBeVisible()

  // The note was saved by the realtime session.
  await advisorContext.close()
  await page.waitForTimeout(1500)
  await page.reload()
  await hydrated(page)
  await expect(page.getByRole('list', { name: 'Notizen in Kanäle' })).toContainText(
    'Fachmesse Intersolar',
  )
})

test('no canvas request left our own origin', () => {
  expect([...new Set(external)]).toEqual([])
})
