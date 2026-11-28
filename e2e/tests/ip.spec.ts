import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Industrial property rights: a team records a right, takes over a typical
 * deadline and uploads a document; the advisory team keeps the overview; the
 * deadlines appear in the calendar and in the personal iCal feed.
 */
const FOUNDER = 'team2@nordstadt.example' // Sophie Brandt, MediTrack (no rights in the seed)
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
test.afterAll(() => expect(external).toEqual([]))

/** `YYYY-MM-DD` in the platform time zone, `days` from now. */
function dayFromNow(days: number) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(
    new Date(Date.now() + days * 86_400_000),
  )
}

const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n')

test('team records a right, takes over a typical deadline and uploads a document', async ({
  page,
}) => {
  await signIn(page, FOUNDER)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Schutzrechte' })
    .click()
  // Founders with one team land directly on its rights.
  await expect(page).toHaveURL(/\/schutzrechte\/[0-9a-f-]{36}$/)
  await hydrated(page)
  await expect(page.getByRole('heading', { name: 'Noch keine Schutzrechte erfasst' })).toBeVisible()
  await expectNoAxeViolations(page, 'ip team page, empty')

  await page.getByRole('button', { name: 'Schutzrecht erfassen' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Schutzrecht erfassen' })
  await dialog.getByRole('button', { name: 'Erfassen' }).click()
  await expect(dialog.getByText('Bitte geben Sie eine Bezeichnung ein.').first()).toBeVisible()
  await dialog.getByLabel('Art des Schutzrechts').selectOption({ label: 'Patent' })
  await dialog.getByLabel('Bezeichnung').fill('Dosierhilfe mit Erinnerungsfunktion')
  await expectNoAxeViolations(page, 'ip create dialog')
  await dialog.getByRole('button', { name: 'Erfassen' }).click()

  await expect(page).toHaveURL(/\/schutzrechte\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/)
  await hydrated(page)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Dosierhilfe mit Erinnerungsfunktion' }),
  ).toBeVisible()
  await expect(page.getByText('Vertraulich', { exact: true })).toBeVisible()
  await expect(page.getByText('Tragen Sie in den Stammdaten den Anmeldetag ein')).toBeVisible()

  // Master data: the filing date makes the typical deadlines appear.
  await page.getByLabel('Anmeldetag').fill(dayFromNow(-60))
  await page.getByLabel('Amt bzw. Region').fill('DPMA')
  await page.getByLabel('Kosten bisher in Euro').fill('320.50')
  await page.getByRole('button', { name: 'Stammdaten speichern' }).click()
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible()

  await page
    .getByRole('button', { name: 'Übernehmen: Prioritätsfrist für Nachanmeldungen' })
    .click()
  const deadlineDialog = page.getByRole('dialog', { name: 'Frist eintragen' })
  await expect(deadlineDialog.getByLabel('Bezeichnung der Frist')).toHaveValue(
    'Prioritätsfrist für Nachanmeldungen',
  )
  await expect(deadlineDialog.getByLabel('Fällig am')).not.toHaveValue('')
  await deadlineDialog.getByLabel('einen Tag vorher').check()
  await expectNoAxeViolations(page, 'ip deadline dialog')
  await deadlineDialog.getByRole('button', { name: 'Frist speichern' }).click()
  await expect(page.getByText('Frist eingetragen.')).toBeVisible()
  const deadlines = page.getByRole('list', { name: 'Fristen' })
  await expect(deadlines).toContainText('Prioritätsfrist für Nachanmeldungen')
  await expect(deadlines).toContainText(
    'Erinnerung: 30 Tage vorher, 7 Tage vorher, einen Tag vorher',
  )
  await expect(
    page.getByRole('button', { name: 'Übernehmen: Prioritätsfrist für Nachanmeldungen' }),
  ).toHaveCount(0)

  await page.getByLabel('Erledigt: Prioritätsfrist für Nachanmeldungen').check()
  await expect(page.getByText('Frist als erledigt markiert.')).toBeVisible()
  await expect(deadlines.getByText('Erledigt', { exact: true }).first()).toBeVisible()

  // Documents: the type is checked by content, downloads are attachments.
  const file = page.getByLabel('Datei')
  await file.setInputFiles({
    name: 'notiz.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('<html><script>'),
  })
  await page.getByRole('button', { name: 'Hochladen' }).click()
  await expect(
    page.getByText('Dieser Dateityp wird nicht unterstützt.', { exact: false }).first(),
  ).toBeVisible()
  await expect(file).toHaveAttribute('aria-invalid', 'true')

  await file.setInputFiles({ name: 'Anmeldung.pdf', mimeType: 'application/pdf', buffer: PDF })
  await page.getByRole('button', { name: 'Hochladen' }).click()
  await expect(page.getByText('Dokument hochgeladen.')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Dokumente' })).toContainText('Anmeldung.pdf')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Herunterladen: Anmeldung.pdf' }).click(),
  ])
  expect(download.suggestedFilename()).toBe('Anmeldung.pdf')
  await expectNoAxeViolations(page, 'ip detail page')
})

test('advisory team filters all rights and sees them on the team and readiness pages', async ({
  page,
}) => {
  await signIn(page, ADVISOR)
  await page.goto('/schutzrechte')
  await hydrated(page)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Gewerbliche Schutzrechte' }),
  ).toBeVisible()
  const table = page.getByRole('table', { name: 'Schutzrechte aller Teams' })
  await expect(table).toContainText('Verfahren zur Ertragsprognose für steckerfertige Solaranlagen')
  await expect(table).toContainText('Dosierhilfe mit Erinnerungsfunktion')
  await expect(page.getByRole('list', { name: 'Fristen der nächsten 90 Tage' })).toContainText(
    'Stellungnahme zum Recherchebericht',
  )
  await expectNoAxeViolations(page, 'ip overview')

  await page.getByLabel('Art', { exact: true }).selectOption({ label: 'Marke' })
  await expect(page.getByText('Ein Schutzrecht', { exact: true })).toBeVisible()
  await expect(table.getByRole('row')).toHaveCount(2)
  await page.getByRole('button', { name: 'Filter zurücksetzen' }).click()
  await page.getByLabel('Titel oder Aktenzeichen').fill('104 512')
  await expect(table.getByRole('row')).toHaveCount(2)
  await table.getByRole('link', { name: /Ertragsprognose/ }).click()
  await expect(page).toHaveURL(/\/schutzrechte\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/)
  const teamId = new URL(page.url()).pathname.split('/')[2]!
  await hydrated(page)
  // The advisory team may edit the notes on freedom to operate.
  await expect(page.getByLabel('Notizen zur Handlungsfreiheit')).toHaveValue(/DEPATISnet/)

  // Tab on the team page of the CRM.
  await page.goto(`/teams/${teamId}`)
  await hydrated(page)
  await page.getByRole('tab', { name: 'Schutzrechte' }).click()
  await expect(page.getByText('3 Schutzrechte', { exact: true })).toBeVisible()
  await expectNoAxeViolations(page, 'team page, ip tab')

  // Hint next to the dimension "IP" of the readiness model.
  await page.goto(`/reifegrad/${teamId}`)
  await hydrated(page)
  await expect(
    page.getByText('Schutzrechte: 3 erfasst, 1 davon angemeldet oder erteilt'),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Schutzrechte ansehen' })).toBeVisible()
})

test('deadlines appear in the calendar and in the personal calendar feed', async ({
  page,
  request,
}) => {
  await signIn(page, SOLAR_FOUNDER)
  // The seed places the priority deadline 25 days ahead.
  await page.goto(`/kalender?monat=${dayFromNow(25).slice(0, 7)}`)
  await hydrated(page)
  const entry = page.getByRole('link', {
    name: 'Frist: Prioritätsfrist für Nachanmeldungen (EP/PCT)',
  })
  await expect(entry.first()).toBeVisible()
  await expectNoAxeViolations(page, 'calendar with ip deadlines')

  await page.getByRole('button', { name: 'Kalender-Link erstellen' }).click()
  await expect(page.getByText('Kalender-Link erstellt.')).toBeVisible()
  const url = await page.getByLabel('Ihr Kalender-Link').inputValue()
  expect(url).toMatch(/\/api\/crm\/feed\/[\w-]{43}\.ics$/)
  await expectNoAxeViolations(page, 'calendar feed link')

  // Calendar apps fetch the feed without a session.
  const response = await request.get(url)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('text/calendar')
  const ics = (await response.text()).replace(/\r\n /g, '')
  expect(ics).toContain('BEGIN:VCALENDAR')
  expect(ics).toContain('SUMMARY:Frist: Prioritätsfrist für Nachanmeldungen (EP/PCT) (SolarSense)')
  expect(ics).not.toContain('Interne Fallbesprechung')

  await page.getByRole('button', { name: 'Kalender-Link löschen' }).click()
  await expect(page.getByText('Kalender-Link gelöscht.', { exact: false })).toBeVisible()
  expect((await request.get(url)).status()).toBe(404)
})
