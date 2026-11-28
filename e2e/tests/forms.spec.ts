import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Forms and settings beyond the main workflows: team and appointment
 * dialogs, dragging on the Kanban board, the article form and import,
 * logo upload, module switches, support phases, the readiness model and the
 * AI settings.
 * Every test puts shared settings back, so later tests see the seed.
 */
const ADMIN = 'admin@nordstadt.example'
const ADVISOR = 'beratung@nordstadt.example'

// 1×1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

async function open(page: Page, path: string) {
  await page.goto(path)
  await hydrated(page)
}

test('advisor creates a team and drags it to the next phase', async ({ page }) => {
  await signIn(page, ADVISOR)
  await open(page, '/teams')
  await page.getByRole('button', { name: 'Team anlegen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Neues Gründungsteam' })
  await dialog.getByLabel('Name', { exact: true }).fill('PflegeBot')
  await dialog.getByLabel('Kurzbeschreibung – optional').fill('Assistenz für Pflegedokumentation')
  await dialog.getByLabel('Betreuungsphase – optional').selectOption({ label: 'Erstkontakt' })
  await expectNoAxeViolations(page, 'team dialog')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Team angelegt.')).toBeVisible()

  await open(page, '/teams')
  await page.getByRole('tab', { name: 'Kanban' }).click()
  const board = page.getByRole('group', { name: 'Kanban nach Betreuungsphasen' })
  const card = board.getByRole('listitem').filter({ hasText: 'PflegeBot' })
  const target = board.getByRole('region', { name: 'Ideenschärfung' })
  await expect(board.getByRole('region', { name: 'Erstkontakt' })).toContainText('PflegeBot')
  await card.dragTo(target)
  await expect(page.getByText('PflegeBot ist jetzt in Phase „Ideenschärfung“.')).toBeVisible()
  await expect(target).toContainText('PflegeBot')
})

test('advisor schedules an appointment', async ({ page }) => {
  await signIn(page, ADVISOR)
  await open(page, '/kalender')
  await page.getByRole('button', { name: 'Termin anlegen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Neuer Termin' })
  await dialog.getByLabel('Titel').fill('Pitch-Training SolarSense')
  await dialog.getByLabel('Gründungsteam').selectOption({ label: 'SolarSense' })
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
  await dialog.getByLabel('Beginn').fill(`${today}T10:00`)
  await dialog.getByLabel('Ort – optional').fill('Raum 2.14')
  await expectNoAxeViolations(page, 'appointment dialog')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Termin gespeichert.')).toBeVisible()
  await expect(page.getByRole('table', { name: /^Termine im/ })).toContainText(
    'Pitch-Training SolarSense',
  )
})

test('advisor writes an article and imports another one', async ({ page }) => {
  await signIn(page, ADVISOR)
  await open(page, '/wissen/neu')
  await page.getByLabel('Titel').fill('Interviewleitfaden Pflege')
  await page.getByLabel('Kategorie – optional').selectOption({ label: 'Kunden & Markt' })
  await page
    .getByLabel('Kurzbeschreibung – optional')
    .fill('Fragen für Gespräche mit Pflegekräften')
  await page.getByLabel('Text – optional').fill('## Einstieg\n\n- Wie sieht Ihr Arbeitstag aus?')
  await page.getByRole('tab', { name: 'Vorschau' }).click()
  await expect(page.getByRole('heading', { name: 'Einstieg' })).toBeVisible()
  await expectNoAxeViolations(page, 'article form')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Interviewleitfaden Pflege' }),
  ).toBeVisible()

  await open(page, '/wissen/import')
  await page
    .getByLabel('Inhalt')
    .fill(
      JSON.stringify([
        { title: 'Checkliste Erstgespräch', summary: 'Vorbereitung', type: 'Checkliste' },
      ]),
    )
  await page.getByRole('button', { name: 'Prüfen (Vorschau)' }).click()
  await expect(page.getByText('1 neu, 0 aktualisiert, 0 übersprungen')).toBeVisible()
  await expectNoAxeViolations(page, 'import preview')
  await page.getByRole('button', { name: '1 Artikel importieren' }).click()
  const result = page.getByRole('status').filter({ hasText: 'Import abgeschlossen' })
  await expect(result).toContainText('1 angelegt, 0 aktualisiert, 0 übersprungen.')
})

test('admin uploads and removes the logo', async ({ page }) => {
  await signIn(page, ADMIN)
  await open(page, '/admin/erscheinungsbild')
  await page.getByLabel('Logo-Datei').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: PNG,
  })
  await page.getByRole('button', { name: 'Logo hochladen' }).click()
  await expect(page.getByText('Logo gespeichert.')).toBeVisible()
  await expect(page.getByRole('img', { name: /Gründungszentrum Nordstadt/ }).first()).toBeVisible()
  await expectNoAxeViolations(page, 'branding with logo')

  page.once('dialog', (confirm) => void confirm.accept())
  await page.getByRole('button', { name: 'Logo entfernen' }).click()
  await expect(page.getByText('Logo entfernt.')).toBeVisible()
  await expect(page.getByText('Es ist noch kein Logo hinterlegt.')).toBeVisible()
})

test('admin switches a module off and on again', async ({ page }) => {
  await signIn(page, ADMIN)
  await open(page, '/admin/module')
  await expectNoAxeViolations(page, 'modules')
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' })
  const canvas = page.getByRole('checkbox', { name: 'Business Model Canvas' })
  await expect(nav.getByRole('link', { name: 'Business Model Canvas' })).toBeVisible()

  await canvas.uncheck()
  await expect(page.getByText('Modul „Business Model Canvas“ ausgeschaltet.')).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Business Model Canvas' })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'Administration' })).toBeDisabled()

  await canvas.check()
  await expect(page.getByText('Modul „Business Model Canvas“ eingeschaltet.')).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Business Model Canvas' })).toBeVisible()
})

test('admin configures the support phases', async ({ page }) => {
  await signIn(page, ADMIN)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Betreuungsphasen' })
    .click()
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Betreuungsphasen' })).toBeVisible()
  await expect(page.getByLabel('Name der Phase 1')).toHaveValue('Erstkontakt')
  // A phase with teams cannot be removed; the reason stands at the row.
  await expect(page.getByRole('button', { name: 'Entfernen: Ideenschärfung' })).toBeDisabled()
  await expectNoAxeViolations(page, 'support phases')

  await page.getByRole('button', { name: 'Phase hinzufügen' }).click()
  await expect(page.getByLabel('Name der Phase 7')).toBeFocused()
  await page.getByRole('button', { name: 'Phasen speichern' }).click()
  await expect(page.getByText('Bitte geben Sie einen Namen an.')).toBeVisible()
  await page.getByLabel('Name der Phase 7').fill('Nachbetreuung')
  await page.getByRole('button', { name: 'Nach oben: Nachbetreuung' }).click()
  await expect(page.getByLabel('Name der Phase 6')).toHaveValue('Nachbetreuung')
  await page.getByRole('button', { name: 'Phasen speichern' }).click()
  await expect(page.getByText('Die Betreuungsphasen sind gespeichert.')).toBeVisible()

  // The Kanban of the CRM shows the new column in its place.
  await open(page, '/teams?ansicht=kanban')
  const board = page.getByRole('group', { name: 'Kanban nach Betreuungsphasen' })
  await expect(board.getByRole('heading', { name: 'Nachbetreuung' })).toBeVisible()
  await expect(board.getByRole('heading', { level: 2 }).nth(5)).toHaveText('Nachbetreuung')

  // Put the seed back for later tests.
  await open(page, '/admin/betreuungsphasen')
  await page.getByRole('button', { name: 'Entfernen: Nachbetreuung' }).click()
  await page.getByRole('button', { name: 'Phasen speichern' }).click()
  await expect(page.getByText('Die Betreuungsphasen sind gespeichert.')).toBeVisible()
  await expect(page.getByLabel('Name der Phase 7')).toHaveCount(0)
})

test('admin edits the readiness model', async ({ page }) => {
  await signIn(page, ADMIN)
  await open(page, '/admin/reifegrad-modell')
  const description = page.getByLabel('Beschreibung – optional').first()
  const original = await description.inputValue()
  await expectNoAxeViolations(page, 'readiness model')

  await description.fill('Angepasst für den Test.')
  await page.getByRole('button', { name: 'Speichern' }).first().click()
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible()
  await open(page, '/admin/reifegrad-modell')
  await expect(page.getByLabel('Beschreibung – optional').first()).toHaveValue(
    'Angepasst für den Test.',
  )

  await page.getByLabel('Beschreibung – optional').first().fill(original)
  await page.getByRole('button', { name: 'Speichern' }).first().click()
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible()
})

test('admin changes which data the AI may receive', async ({ page }) => {
  await signIn(page, ADMIN)
  await open(page, '/admin/ki')
  await expectNoAxeViolations(page, 'AI settings')
  const finance = page.getByRole('checkbox', {
    name: 'Finanzdaten an Demo-Modell (ohne KI) senden',
  })
  await expect(finance).toBeChecked()
  // Unavailable providers cannot be selected.
  await expect(page.getByRole('option', { name: 'Claude API – nicht eingerichtet' })).toBeDisabled()

  await finance.uncheck()
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible()
  await open(page, '/admin/ki')
  await expect(finance).not.toBeChecked()

  await finance.check()
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible()
})
