import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Smoke tests for the modules around the readiness core: administration
 * (branding, invitations), advisory CRM (table, Kanban, team detail,
 * calendar) and the knowledge base. Each page is also checked with axe.
 */
const ADMIN = 'admin@nordstadt.example'
const ADVISOR = 'beratung@nordstadt.example'

test('admin changes the primary color and it applies without reload', async ({ page }) => {
  await signIn(page, ADMIN)
  await page.goto('/admin/erscheinungsbild')
  await hydrated(page)
  const brand = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--gp-color-brand').trim(),
    )
  expect(await brand()).toBe('#171a8f')

  const useDefault = page.getByLabel('Standardfarbe der Plattform verwenden')
  if (await useDefault.isChecked()) await useDefault.uncheck()
  const hex = page.getByLabel('Farbwert (Hex)')

  // A color that is too light for text on white is refused with an explanation.
  await hex.fill('#ffd400')
  await expect(page.getByText('Kontrast nicht ausreichend')).toBeVisible()

  await hex.fill('#7a1f5c')
  await expect(page.getByText('Kontrast ausreichend')).toBeVisible()
  await expectNoAxeViolations(page, 'branding')
  await page.getByRole('button', { name: 'Änderungen speichern' }).click()
  await expect(page.getByText('Erscheinungsbild gespeichert.')).toBeVisible()
  await expect.poll(brand).toBe('#7a1f5c')

  // Back to the platform default so later tests see the seeded look.
  await useDefault.check()
  await page.getByRole('button', { name: 'Änderungen speichern' }).click()
  await expect.poll(brand).toBe('#171a8f')
})

test('admin invites a founder and the invitation link works', async ({ page, browser }) => {
  await signIn(page, ADMIN)
  await page.goto('/admin/nutzer')
  await hydrated(page)
  await expect(page.getByRole('row', { name: /Jonas Petersen/ })).toBeVisible()
  await expectNoAxeViolations(page, 'members')

  await page.getByRole('button', { name: 'Person einladen' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Person einladen' })
  await dialog.getByLabel('E-Mail-Adresse').fill('neu@meditrack.example')
  await dialog.getByLabel('Rolle').selectOption({ label: 'Gründer:in' })
  await dialog.getByLabel('Gründungsteam').selectOption({ label: 'MediTrack' })
  await dialog.getByRole('button', { name: 'Einladung senden' }).click()
  await expect(page.getByText('Einladung erstellt')).toBeVisible()
  const link = await page.getByLabel('Einladungslink').inputValue()
  expect(link).toMatch(/\/einladung\/[\w-]{20,}$/)

  // The invited person opens the link without being signed in.
  const guest = await browser.newContext()
  const guestPage = await guest.newPage()
  await guestPage.goto(new URL(link).pathname)
  await expect(guestPage.getByText('Gründungszentrum Nordstadt').first()).toBeVisible()
  await expectNoAxeViolations(guestPage, 'invitation')
  await guest.close()
})

test('advisor works with the team table, the Kanban board and the team page', async ({ page }) => {
  await signIn(page, ADVISOR)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Gründungsteams' })
    .click()
  await hydrated(page)
  const table = page.getByRole('table', { name: /Gründungsteams/ })
  await expect(table.getByRole('row', { name: /SolarSense/ })).toBeVisible()
  await expectNoAxeViolations(page, 'team table')

  await page.getByLabel('Suche').fill('Solar')
  await expect(table.getByRole('row', { name: /MediTrack/ })).toHaveCount(0)
  await expect(table.getByRole('row', { name: /SolarSense/ })).toBeVisible()
  await page.getByLabel('Suche').fill('')

  // Kanban: move a team without dragging (alternative required by WCAG 2.5.7).
  await page.getByRole('tab', { name: 'Kanban' }).click()
  const move = page.getByLabel('Phase ändern: LinguaBridge')
  await expect(move).toBeVisible()
  await expectNoAxeViolations(page, 'kanban')
  await move.selectOption({ label: 'Konzept & Validierung' })
  await expect(
    page.getByText('LinguaBridge ist jetzt in Phase „Konzept & Validierung“.'),
  ).toBeVisible()

  // Team page: tabs contributed by the modules, including the readiness profile.
  await page.goto('/teams')
  await hydrated(page)
  await page
    .getByRole('table', { name: /Gründungsteams/ })
    .getByRole('link', { name: 'SolarSense' })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'SolarSense' })).toBeVisible()
  await hydrated(page)
  await page.getByRole('tab', { name: 'Reifegrad' }).click()
  await expect(page.getByRole('img', { name: /Reifegrad-Profil von SolarSense/ })).toBeVisible()
  await expectNoAxeViolations(page, 'team page')
  await page.getByRole('tab', { name: 'Aufgaben' }).click()
  await expect(
    page.locator('.task-list__title', { hasText: 'Funktionsprototyp des Sensors im Feldtest' }),
  ).toBeVisible()
})

test('calendar and knowledge base are usable', async ({ page }) => {
  await signIn(page, ADVISOR)
  await page.goto('/kalender')
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Kalender' })).toBeVisible()
  await expectNoAxeViolations(page, 'calendar')

  await page.goto('/wissen')
  await hydrated(page)
  await page.getByLabel('Suchbegriff').fill('Patent')
  await page.getByRole('button', { name: 'Suchen' }).click()
  // The search really ran (empty filters must not block the form).
  await expect(page).toHaveURL(/[?&]q=Patent/)
  const hit = page.getByRole('link', { name: /Schutzrechte im Überblick/ }).first()
  await expect(hit).toBeVisible()
  await expectNoAxeViolations(page, 'knowledge search')
  await hit.click()
  await expect(
    page.getByRole('heading', { level: 1, name: /Schutzrechte im Überblick/ }),
  ).toBeVisible()
  await expectNoAxeViolations(page, 'knowledge article')
})
