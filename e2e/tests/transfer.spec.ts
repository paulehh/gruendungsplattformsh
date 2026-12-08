import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Data export (J4), subject access (J3) and list exports (J1) in the
 * browser: a founder downloads the package of their team, the admin creates
 * the access for a person, the advisory team cannot – and exports CRM lists.
 */
const ADMIN = 'admin@nordstadt.example'
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER = 'team@nordstadt.example' // Lena Hoffmann, SolarSense

test('founders download the data package of their team', async ({ page }) => {
  await signIn(page, FOUNDER)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Datenexport' })
    .click()
  await expect(page).toHaveURL(/\/datenexport$/)
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Datenexport' })).toBeVisible()
  // One team: no choice to make, the preview is there right away.
  await expect(page.getByLabel('Gründungsteam')).toHaveCount(0)
  const preview = page.getByRole('table', { name: 'Enthaltene Daten für SolarSense' })
  await expect(preview.getByRole('rowheader', { name: 'Gründungsteam', exact: true })).toBeVisible()
  await expect(preview.getByRole('rowheader', { name: 'Business Model Canvas' })).toBeVisible()
  // Internal notes of the advisory team are never part of a founder's package.
  await expect(preview.getByRole('rowheader', { name: /Notizen des Beratungsteams/ })).toHaveCount(
    0,
  )
  await expectNoAxeViolations(page, 'data export')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Datenpaket herunterladen: SolarSense' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^datenpaket-solarsense-\d{4}-\d{2}-\d{2}\.zip$/)
  await expect(page.getByText('Das Datenpaket für SolarSense wird heruntergeladen.')).toBeVisible()
  // The founder has no subject access.
  await expect(
    page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', {
      name: 'Datenauskunft',
    }),
  ).toHaveCount(0)
})

test('admins create the subject access for a person', async ({ page }) => {
  await signIn(page, ADMIN)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Datenauskunft' })
    .click()
  await expect(page).toHaveURL(/\/admin\/datenauskunft$/)
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Datenauskunft' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Noch keine Person ausgewählt' })).toBeVisible()
  await expectNoAxeViolations(page, 'subject access, empty')

  await page
    .getByLabel('Person')
    .selectOption({ label: 'Lena Hoffmann – Gründer:in, team@nordstadt.example' })
  await expect(
    page.getByRole('heading', { name: 'Enthaltene Daten für Lena Hoffmann' }),
  ).toBeVisible()
  const preview = page.getByRole('table', { name: 'Bereiche der Auskunft mit Anzahl der Einträge' })
  await expect(preview.getByRole('rowheader', { name: 'Konto', exact: true })).toBeVisible()
  await expect(
    preview.getByRole('rowheader', { name: 'Notizen des Beratungsteams zu deinen Teams' }),
  ).toBeVisible()
  await expect(page.getByText('Vor der Herausgabe prüfen')).toBeVisible()
  await expectNoAxeViolations(page, 'subject access, preview')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Auskunft herunterladen' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(
    /^datenauskunft-lena-hoffmann-\d{4}-\d{2}-\d{2}\.zip$/,
  )
  await expect(
    page.getByText('Die Auskunft für Lena Hoffmann wird heruntergeladen.', { exact: false }),
  ).toBeVisible()

  // The audit trail names the access.
  await page.goto('/admin/protokoll')
  await hydrated(page)
  await expect(page.getByRole('cell', { name: 'Datenauskunft erstellt' }).first()).toBeVisible()
})

test('the advisory team has no subject access', async ({ page }) => {
  await signIn(page, ADVISOR)
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' })
  await expect(nav.getByRole('link', { name: 'Datenexport' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Datenauskunft' })).toHaveCount(0)
  const response = await page.request.get('/api/transfer/subjects')
  expect(response.status()).toBe(403)

  // Advisors choose the team; the package of any team is available.
  await nav.getByRole('link', { name: 'Datenexport' }).click()
  await hydrated(page)
  await page.getByLabel('Gründungsteam').selectOption({ label: 'MediTrack' })
  await expect(page.getByRole('table', { name: 'Enthaltene Daten für MediTrack' })).toBeVisible()
  await expect(
    page.getByRole('rowheader', { name: 'Notizen des Beratungsteams (intern)' }),
  ).toBeVisible()
  await expectNoAxeViolations(page, 'data export, advisory')
  const file = await page.request.get(
    (await page
      .getByRole('link', { name: 'Datenpaket herunterladen: MediTrack' })
      .getAttribute('href'))!,
  )
  expect(file.headers()['content-type']).toBe('application/zip')
  expect(file.headers()['content-disposition']).toMatch(
    /^attachment; filename="datenpaket-meditrack-/,
  )
  expect(file.headers()['x-content-type-options']).toBe('nosniff')
})

test('the advisory team exports the CRM lists with the filters of the page', async ({ page }) => {
  await signIn(page, ADVISOR)
  await page.goto('/teams')
  await hydrated(page)
  await page.getByLabel('Suche').fill('solar')
  await expect(page.getByRole('rowheader', { name: /MediTrack/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Exportieren' }).click()
  const dialog = page.getByRole('dialog', { name: 'Teams exportieren' })
  await expect(dialog.getByText('Einträge: 1')).toBeVisible()
  await expectNoAxeViolations(page, 'team list export')
  await dialog.getByLabel('Format').selectOption({ label: 'JSON (maschinenlesbar)' })
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('link', { name: 'Herunterladen' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^gruendungsteams-\d{4}-\d{2}-\d{2}\.json$/)
  const json = JSON.parse(await readFile((await download.path())!, 'utf8'))
  expect(json.rows.map((row: { name: string }) => row.name)).toEqual(['SolarSense'])
  await expect(page.getByText('Die Datei wird heruntergeladen.')).toBeVisible()
  await expect(dialog).toBeHidden()

  // The requests page exports what its filter shows, as CSV.
  await page.goto('/anfragen')
  await hydrated(page)
  await page.getByRole('button', { name: 'Exportieren' }).click()
  const requests = page.getByRole('dialog', { name: 'Gesprächsanfragen exportieren' })
  await requests.getByLabel('Format').selectOption({ label: 'CSV (Semikolon, UTF-8)' })
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    requests.getByRole('link', { name: 'Herunterladen' }).click(),
  ])
  expect(csv.suggestedFilename()).toMatch(/^gespraechsanfragen-.*\.csv$/)
  const text = await readFile((await csv.path())!, 'utf8')
  expect(text.split('\r\n')[0]).toBe(
    '\ufeffGründungsteam;Angefragt von;Thema;Anliegen;Herkunft;Status;Angefragt am;Abgeschlossen am',
  )
})
