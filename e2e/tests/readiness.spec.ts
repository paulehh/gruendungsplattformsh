import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn, signOut } from './helpers'

/**
 * The core workflow of the platform, end to end: a founding team assesses
 * itself, the advisory team adds its external assessment, both see the
 * comparison, suggestions become tasks. Plus tenant isolation, accessibility
 * (axe) and "no third-party requests".
 */
test.describe.configure({ mode: 'serial' })

const FOUNDER = 'team2@nordstadt.example' // Sophie Brandt, team MediTrack (no rounds in the seed)
const ADVISOR = 'beratung@nordstadt.example'
const FOREIGN_ADVISOR = 'beratung@suedhafen.example'

const SELF_LEVELS = [4, 2, 2, 1, 2, 1]
const EXTERNAL_LEVELS = [2, 2, 2, 1, 2, 2] // first dimension: two levels below the self-assessment

let teamUrl = ''
const external: string[] = []

/** Fills the six dimension steps of the wizard and stops on the summary step. */
async function fillAssessment(page: Page, levels: number[], rationale: string) {
  for (const [index, level] of levels.entries()) {
    await expect(page.getByText(`Schritt ${index + 1} von 7`)).toBeVisible()
    await page.getByRole('radio', { name: new RegExp(`^Stufe ${level} ·`) }).check()
    await page.getByLabel('Begründung').fill(`${rationale} (Dimension ${index + 1})`)
    await page.getByRole('button', { name: 'Speichern und weiter' }).click()
  }
  await expect(page.getByRole('heading', { name: 'Prüfen und abgeben' })).toBeVisible()
}

test.beforeEach(async ({ page, baseURL }) => {
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(baseURL!) && !url.startsWith('data:') && !url.startsWith('blob:'))
      external.push(url)
  })
})

test('sends a strict content security policy', async ({ page }) => {
  const response = await page.goto('/login')
  const csp = response!.headers()['content-security-policy'] ?? ''
  expect(csp).toContain("default-src 'self'")
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+'/)
  expect(csp).toContain("style-src 'self'")
  expect(csp).not.toContain('unsafe-inline')
  await hydrated(page)
  await expectNoAxeViolations(page, 'login')
})

test('founding team submits its self-assessment', async ({ page }) => {
  await signIn(page, FOUNDER)
  await expect(page.getByRole('heading', { level: 1, name: 'Hallo Sophie' })).toBeVisible()
  await expectNoAxeViolations(page, 'founder start page')

  await page.getByRole('link', { name: /Reifegrad ansehen/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Reifegrad: MediTrack' })).toBeVisible()
  await hydrated(page)
  teamUrl = new URL(page.url()).pathname
  await expect(page.getByText('Noch keine abgegebene Bewertung')).toBeVisible()
  await expectNoAxeViolations(page, 'team page without assessments')

  await page.getByRole('button', { name: 'Selbstbewertung starten' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Selbstbewertung' })).toBeVisible()
  await hydrated(page)
  await expectNoAxeViolations(page, 'assessment wizard')

  // The summary refuses to submit an incomplete assessment.
  await page.getByRole('button', { name: 'Prüfen und abgeben' }).click()
  await expect(page.getByText('6 Dimensionen sind noch nicht vollständig')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Selbstbewertung abgeben' })).toHaveCount(0)
  await page
    .getByRole('navigation', { name: 'Schritte der Bewertung' })
    .getByRole('button')
    .first()
    .click()

  await fillAssessment(page, SELF_LEVELS, 'Aus unserer Sicht sind die Kriterien erfüllt')
  await expectNoAxeViolations(page, 'assessment summary')
  await page.getByRole('button', { name: 'Selbstbewertung abgeben' }).click()

  await expect(page.getByRole('heading', { name: 'Selbstbewertung abgegeben' })).toBeVisible()
  // The profile shows the team's own values; there is no external assessment yet.
  await expect(page.getByRole('img', { name: /Reifegrad-Profil von MediTrack/ })).toBeVisible()
  await expect(page.getByText('Nur Selbstbewertung').first()).toBeVisible()
  await signOut(page)
})

test('advisor adds the external assessment and sees the comparison', async ({ page }) => {
  await signIn(page, ADVISOR)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Reifegrad' })
    .click()
  const row = page.getByRole('row', { name: /MediTrack/ })
  await expect(row.getByText('Fremdbewertung ausstehend')).toBeVisible()
  await expectNoAxeViolations(page, 'readiness overview')
  await row.getByRole('link', { name: 'MediTrack' }).click()
  await hydrated(page)

  await page.getByRole('button', { name: 'Fremdbewertung starten' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fremdbewertung' })).toBeVisible()
  await hydrated(page)
  // The team's self-assessment is shown next to the form.
  await expect(page.getByRole('heading', { name: 'Selbstbewertung des Teams' })).toBeVisible()
  await expect(
    page.getByText('Aus unserer Sicht sind die Kriterien erfüllt (Dimension 1)'),
  ).toBeVisible()

  await fillAssessment(page, EXTERNAL_LEVELS, 'Nach den vorgelegten Unterlagen belegt')
  await page.getByRole('button', { name: 'Fremdbewertung abgeben' }).click()

  // Both assessments are in: the round closes and the comparison appears.
  await expect(page.getByRole('heading', { name: 'Runde abgeschlossen' })).toBeVisible()
  await expect(page.getByText('Eine Dimension weicht deutlich ab')).toBeVisible()
  const rows = page.locator('.rd-comparison__rows')
  await expect(rows.getByText('Deutliche Abweichung: 2 Stufen')).toBeVisible()
  await expect(rows.getByText('Das Team schätzt sich höher ein.')).toBeVisible()
  await expect(page.getByRole('img', { name: /Reifegrad-Profil von MediTrack/ })).toBeVisible()
  await expectNoAxeViolations(page, 'comparison')

  // Table view as the accessible twin of the charts.
  await page.getByText('Als Tabelle anzeigen').click()
  await expect(
    page.getByRole('table', { name: 'Selbst- und Fremdbewertung je Dimension' }),
  ).toBeVisible()

  // History tab.
  await page.getByRole('tab', { name: 'Verlauf' }).click()
  await expect(page.getByRole('table', { name: 'Bewertungsrunden' })).toBeVisible()
  await expectNoAxeViolations(page, 'history')

  // Suggestions for the next level: generate, release one, assign one as a milestone.
  await page.getByRole('tab', { name: 'Vorschläge' }).click()
  await page.getByRole('button', { name: 'Vorschläge erzeugen' }).click()
  const suggestions = page.locator('.rd-suggestion')
  await expect(suggestions.first()).toBeVisible()
  expect(await suggestions.count()).toBeGreaterThan(5)
  await expect(page.getByText('KI-Empfehlung').first()).toBeVisible()
  await expectNoAxeViolations(page, 'suggestions')

  // Address the rows by their title: the list re-renders after every action.
  const titleOf = async (index: number) =>
    (await suggestions.nth(index).locator('strong').first().innerText()).trim()
  const released = page.locator('.rd-suggestion', { hasText: await titleOf(0) }).first()
  const assigned = page.locator('.rd-suggestion', { hasText: await titleOf(1) }).first()

  await released.getByRole('button', { name: /^Freigeben/ }).click()
  await expect(released.getByText('Freigegeben', { exact: true })).toBeVisible()

  await assigned.getByRole('button', { name: /^Als Aufgabe zuweisen/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Als Aufgabe zuweisen' })
  await dialog.getByLabel('Art').selectOption('milestone')
  await dialog.getByLabel('Fällig am').fill('2027-03-31')
  await expectNoAxeViolations(page, 'assign dialog')
  await dialog.getByRole('button', { name: 'Als Aufgabe zuweisen' }).click()
  await expect(assigned.getByText('Als Aufgabe zugewiesen', { exact: true })).toBeVisible()
  await signOut(page)
})

test('founding team sees comparison, released suggestions and the new task', async ({ page }) => {
  await signIn(page, FOUNDER)
  await page.goto(teamUrl)
  await hydrated(page)
  await expect(
    page.locator('.rd-comparison__rows').getByText('Deutliche Abweichung: 2 Stufen'),
  ).toBeVisible()
  // Rationales of both sides are available.
  await page.getByText(/^Begründungen anzeigen: Kund:innen/).click()
  await expect(page.getByText('Nach den vorgelegten Unterlagen belegt (Dimension 1)')).toBeVisible()

  await page.getByRole('tab', { name: 'Vorschläge' }).click()
  const suggestions = page.locator('.rd-suggestion')
  await expect(suggestions).toHaveCount(2) // only what the advisory team released
  await expect(page.getByRole('button', { name: 'Vorschläge erzeugen' })).toHaveCount(0)

  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Aufgaben' })
    .click()
  await expect(page.getByText('Aus Readiness-Vorschlag')).toBeVisible()
  await expect(page.getByText('Fällig: 31.03.2027')).toBeVisible()
  await expectNoAxeViolations(page, 'tasks')

  // Founders have no access to the advisory team's area.
  await page.goto('/teams')
  await expect(page.getByRole('heading', { name: 'Kein Zugriff' })).toBeVisible()
})

test('another organization cannot see the team', async ({ page }) => {
  await signIn(page, FOREIGN_ADVISOR)
  // Own branding is applied: Südhafen uses its own primary color.
  const theme = await page.request.get('/api/branding/theme.css')
  expect(await theme.text()).toContain('#0b6b5c')
  expect(
    await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--gp-color-brand').trim(),
    ),
  ).toBe('#0b6b5c')

  await page.goto(teamUrl)
  await expect(page.getByRole('heading', { name: 'Seite nicht gefunden' })).toBeVisible()
  const api = await page.request.get(`/api/readiness/teams/${teamUrl.split('/').pop()}`)
  expect(api.status()).toBe(404)

  await page.goto('/reifegrad')
  await expect(page.getByRole('row', { name: /HafenLogik/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /MediTrack/ })).toHaveCount(0)
})

test('assistant answers with sources and hands over to the advisory team', async ({ page }) => {
  await signIn(page, FOUNDER)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'KI-Assistent' })
    .click()
  await hydrated(page)
  await page.getByLabel('Deine Frage').fill('Wie bereite ich Kundeninterviews vor?')
  await page.getByRole('button', { name: 'Senden' }).click()
  const log = page.getByRole('log')
  await expect(log.getByText('Quellen', { exact: true })).toBeVisible()
  await expect(log.getByRole('link', { name: /Kundeninterviews/ })).toBeVisible()

  await page
    .getByLabel('Deine Frage')
    .fill('Müssen wir im ersten Jahr schon Umsatzsteuer abführen?')
  await page.getByRole('button', { name: 'Senden' }).click()
  await expect(log.getByText('An dein Beratungsteam weitergegeben')).toBeVisible()
  await expectNoAxeViolations(page, 'assistant')
  await signOut(page)

  await signIn(page, ADVISOR)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Gesprächsanfragen' })
    .click()
  await expect(page.getByText(/Umsatzsteuer/).first()).toBeVisible()
})

test('no request left our own origin', () => {
  expect([...new Set(external)]).toEqual([])
})
