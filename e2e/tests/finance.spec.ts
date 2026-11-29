import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Prices and financial planning (G1–G4) in the browser: a founder calculates
 * a price, starts a plan, adds lines, compares the scenarios and exports the
 * plan; the advisory team reads it on the team page, read-only.
 */
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER_MEDITRACK = 'team2@nordstadt.example' // Sophie Brandt, MediTrack

async function view(page: Page, name: 'Planung' | 'Szenarien' | 'Preise') {
  await page.getByRole('tab', { name }).click()
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
}

test('founders calculate prices, plan their finances and export the plan', async ({ page }) => {
  await signIn(page, FOUNDER_MEDITRACK)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Finanzen' })
    .click()
  await expect(page).toHaveURL(/\/finanzen\/[0-9a-f-]{36}$/)
  await hydrated(page)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Preise und Finanzplanung: MediTrack' }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Noch keine Finanzplanung' })).toBeVisible()
  // Nothing to export yet.
  await expect(page.getByRole('button', { name: 'Exportieren' })).toHaveCount(0)
  await expectNoAxeViolations(page, 'finance, empty plan')

  // G1: calculate a price; the result updates while typing.
  await view(page, 'Preise')
  await expect(page.getByRole('heading', { name: 'Noch keine Kalkulation' })).toBeVisible()
  await page.getByRole('button', { name: 'Preis kalkulieren' }).first().click()
  const priceDialog = page.getByRole('dialog', { name: 'Preis kalkulieren' })
  await priceDialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(priceDialog.getByText('Bitte geben Sie an, was Sie kalkulieren.')).toBeVisible()
  await priceDialog.getByLabel('Produkt oder Leistung').fill('Pflege-Dashboard')
  await priceDialog.getByLabel('Einheit – optional', { exact: true }).fill('Lizenz pro Monat')
  const firstCost = priceDialog.getByRole('group', { name: 'Kostenposition 1' })
  await firstCost.getByLabel('Bezeichnung').fill('Hosting')
  await firstCost.getByLabel('Betrag in Euro').fill('9,00')
  await priceDialog.getByRole('button', { name: 'Kostenposition hinzufügen' }).click()
  const secondCost = priceDialog.getByRole('group', { name: 'Kostenposition 2' })
  await secondCost.getByLabel('Bezeichnung').fill('Support')
  await secondCost.getByLabel('Betrag in Euro').fill('3')
  await priceDialog.getByLabel('Aufschlag in Prozent').fill('150')
  await priceDialog.getByLabel('Fixkosten je Monat in Euro').fill('3.000')
  const result = priceDialog.locator('.fin-figures')
  await expect(result.getByText(/^30,00\s€$/)).toBeVisible()
  await expect(result.getByText('167 Einheiten im Monat')).toBeVisible()
  await expectNoAxeViolations(page, 'price dialog')
  await priceDialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Die Kalkulation „Pflege-Dashboard“ ist angelegt.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pflege-Dashboard' })).toBeVisible()
  await expectNoAxeViolations(page, 'price models')

  // G2: start the plan, then add a revenue and a cost line.
  await view(page, 'Planung')
  await page.getByRole('button', { name: 'Planung beginnen' }).first().click()
  const planDialog = page.getByRole('dialog', { name: 'Planung beginnen' })
  await planDialog.getByLabel('Anfangsbestand in Euro').fill('20.000')
  await expectNoAxeViolations(page, 'plan settings dialog')
  await planDialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Die Finanzplanung ist angelegt.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Kennzahlen' })).toBeVisible()

  await page.getByRole('button', { name: 'Umsatz hinzufügen' }).click()
  const lineDialog = page.getByRole('dialog', { name: 'Position hinzufügen' })
  await lineDialog.getByLabel('Bezeichnung').fill('Lizenzen')
  await lineDialog
    .getByLabel('Wie ergeben sich die Beträge?')
    .selectOption({ label: 'Menge × Preis aus einer Kalkulation' })
  await expect(lineDialog.getByLabel('Kalkulation')).toHaveValue(/[0-9a-f-]{36}/)
  await lineDialog.getByLabel('Menge im Monat (Lizenz pro Monat)').fill('200')
  // Preview of the yearly sums: 200 × 30 € × 12 months.
  await expect(lineDialog.getByText(/^72\.000,00\s€$/).first()).toBeVisible()
  await expectNoAxeViolations(page, 'line dialog')
  await lineDialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Die Position „Lizenzen“ ist hinzugefügt.')).toBeVisible()

  await page.getByRole('button', { name: 'Kosten hinzufügen' }).click()
  await lineDialog.getByLabel('Bezeichnung').fill('Personal')
  await lineDialog.getByLabel('Betrag je Zahlung in Euro').fill('8.000')
  await lineDialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Die Position „Personal“ ist hinzugefügt.')).toBeVisible()
  const costs = page.getByRole('table', { name: /^Kosten von MediTrack/ })
  await expect(costs.getByRole('rowheader', { name: 'Personal' })).toBeVisible()
  await expect(costs.getByText(/^8\.000,00\s€ monatlich, ab /)).toBeVisible()
  await expect(page.getByRole('table', { name: /^Jahresübersicht/ })).toBeVisible()
  await expectNoAxeViolations(page, 'plan with lines')

  // G3: the scenarios as chart and as table; the chart works with the keyboard.
  await view(page, 'Szenarien')
  await expect(
    page.getByRole('heading', { name: 'Kontostand am Monatsende im Vergleich' }),
  ).toBeVisible()
  const chart = page.getByRole('group', { name: /^Kontostand am Monatsende im Vergleich\./ })
  await chart.focus()
  await page.keyboard.press('ArrowRight')
  await expect(chart.locator('[aria-live="polite"]')).toContainText(/Basis: .+, Vorsichtig: /)
  await page.getByText('Als Tabelle anzeigen').click()
  const table = page.getByRole('table', { name: 'Kontostand am Monatsende je Szenario' })
  await expect(table.getByRole('columnheader', { name: 'Vorsichtig' })).toBeVisible()
  await expect(
    page.getByRole('table', { name: 'Kennzahlen der drei Szenarien von MediTrack' }),
  ).toBeVisible()
  await expectNoAxeViolations(page, 'scenarios')

  // G4: export as XLSX and as CSV of one scenario.
  await page.getByRole('button', { name: 'Exportieren' }).click()
  const exportDialog = page.getByRole('dialog', { name: 'Finanzplanung exportieren' })
  await expectNoAxeViolations(page, 'export dialog')
  const [xlsx] = await Promise.all([
    page.waitForEvent('download'),
    exportDialog.getByRole('link', { name: 'Herunterladen' }).click(),
  ])
  expect(xlsx.suggestedFilename()).toMatch(/^finanzplanung-meditrack-\d{4}-\d{2}-\d{2}\.xlsx$/)
  await page.getByRole('button', { name: 'Exportieren' }).click()
  await exportDialog.getByLabel('Format').selectOption({ label: 'Als CSV-Datei (ein Szenario)' })
  await exportDialog.getByLabel('Szenario für die CSV-Datei').selectOption({ label: 'Vorsichtig' })
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    exportDialog.getByRole('link', { name: 'Herunterladen' }).click(),
  ])
  expect(csv.suggestedFilename()).toMatch(
    /^finanzplanung-meditrack-vorsichtig-\d{4}-\d{2}-\d{2}\.csv$/,
  )
  const response = await page.request.get(
    `${new URL(page.url()).pathname.replace('/finanzen/', '/api/finance/teams/')}/export?format=csv`,
  )
  expect(response.headers()['content-disposition']).toMatch(/^attachment; filename="/)
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
  const text = await response.text()
  expect(text.split('\r\n')[1]).toMatch(/^Lizenzen;Umsatz;6000,00;/)
})

test('the advisory team reads the plan on the team page', async ({ page }) => {
  await signIn(page, ADVISOR)
  await page.goto('/teams')
  await hydrated(page)
  await page.getByRole('link', { name: 'SolarSense' }).first().click()
  await expect(page).toHaveURL(/\/teams\/[0-9a-f-]{36}/)
  await hydrated(page)
  await page.getByRole('tab', { name: 'Finanzen' }).click()
  await expect(page.getByRole('heading', { name: 'Finanzplanung (Basis-Szenario)' })).toBeVisible()
  await expect(page.getByText(/^Finanzierungslücke: Im .+ fehlen/)).toBeVisible()
  await expect(page.getByRole('table', { name: 'Kalkulierte Preise von SolarSense' })).toBeVisible()
  await expectNoAxeViolations(page, 'team page, finance tab')

  await page.getByRole('link', { name: 'Finanzplanung öffnen' }).click()
  await expect(page).toHaveURL(/\/finanzen\/[0-9a-f-]{36}$/)
  await hydrated(page)
  await expect(
    page.getByText('Preise und Finanzplanung von SolarSense. Bearbeiten kann nur das Team selbst.'),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zurück zur Teamseite' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Umsatz hinzufügen' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Bearbeiten: Position/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Exportieren' })).toBeVisible()
  await view(page, 'Preise')
  await expect(page.getByRole('button', { name: 'Preis kalkulieren' })).toHaveCount(0)
  await expectNoAxeViolations(page, 'finance, read-only')
})
