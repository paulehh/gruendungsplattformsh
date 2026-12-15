import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn, signOut } from './helpers'

/**
 * M15: modules per startup team. The advisory team switches additional
 * modules per team (team page, Admin › Module); the team's founders see a
 * module only while it is switched on for their team.
 */
const ADMIN = 'admin@nordstadt.example'
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER = 'team2@nordstadt.example' // Sophie Brandt, MediTrack (all modules in the seed)

const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Hauptnavigation' })

async function openTeam(page: Page, name: string) {
  await page.goto('/teams')
  await hydrated(page)
  await page.getByRole('link', { name }).first().click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await hydrated(page)
}

test('advisor switches a module off for a team and its founder no longer sees it', async ({
  page,
}) => {
  await signIn(page, FOUNDER)
  await expect(mainNav(page).getByRole('link', { name: 'Finanzen' })).toBeVisible()
  await signOut(page)

  await signIn(page, ADVISOR)
  await openTeam(page, 'MediTrack')
  await expect(page.getByRole('heading', { level: 2, name: 'Module des Teams' })).toBeVisible()
  const finance = page
    .getByRole('group', { name: 'Module für MediTrack' })
    .getByRole('checkbox', { name: 'Finanzen' })
  await expect(finance).toBeChecked()
  await expectNoAxeViolations(page, 'team overview with modules')
  await finance.uncheck()
  await expect(page.getByText('„Finanzen“ ist für MediTrack ausgeschaltet.')).toBeVisible()

  // The advisory team still sees the tab – with a note that the team does not.
  await page.getByRole('tab', { name: 'Finanzen' }).click()
  await expect(page.getByText('Für das Team nicht freigeschaltet')).toBeVisible()
  await signOut(page)

  await signIn(page, FOUNDER)
  await expect(mainNav(page).getByRole('link', { name: 'Aufgaben' })).toBeVisible()
  await expect(mainNav(page).getByRole('link', { name: 'Finanzen' })).toHaveCount(0)
  await page.goto('/finanzen')
  await expect(page.getByText('Seite nicht gefunden')).toBeVisible()
  await page.goto('/')
  await hydrated(page)
  await signOut(page)

  // Back to the seeded state.
  await signIn(page, ADVISOR)
  await openTeam(page, 'MediTrack')
  await page
    .getByRole('group', { name: 'Module für MediTrack' })
    .getByRole('checkbox', { name: 'Finanzen' })
    .check()
  await expect(page.getByText('„Finanzen“ ist für MediTrack freigeschaltet.')).toBeVisible()
})

test('admin switches a module per team next to the organisation switch', async ({ page }) => {
  await signIn(page, ADMIN)
  await page.goto('/admin/module')
  await hydrated(page)

  // AquaSense keeps the base a new team starts with (seed).
  const teams = page.getByText(/^Business Model Canvas: für \d+ von \d+ Teams freigeschaltet$/)
  await teams.click()
  const aquasense = page.getByLabel('AquaSense: Business Model Canvas')
  await expect(aquasense).not.toBeChecked()
  await expect(page.getByLabel('SolarSense: Business Model Canvas')).toBeChecked()
  await expectNoAxeViolations(page, 'modules per team')

  await aquasense.check()
  await expect(
    page.getByText('„Business Model Canvas“ ist für AquaSense freigeschaltet.'),
  ).toBeVisible()
  await expect(page.getByLabel('AquaSense: Business Model Canvas')).toBeChecked()

  // Switching it off for all teams and on again keeps one entry each in the log.
  await page
    .getByRole('button', { name: 'Für alle Teams ausschalten: Business Model Canvas' })
    .click()
  await expect(
    page.getByText('„Business Model Canvas“ ist für alle Teams ausgeschaltet.'),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Für alle Teams freischalten: Business Model Canvas' })
    .click()
  await expect(
    page.getByText('„Business Model Canvas“ ist für alle Teams freigeschaltet.'),
  ).toBeVisible()

  await page.goto('/admin/protokoll')
  await hydrated(page)
  await expect(
    page.getByRole('row', { name: /Modul für alle Teams freigeschaltet/ }).first(),
  ).toBeVisible()
  await expect(
    page
      .getByRole('row', {
        name: /Modul für ein Team freigeschaltet.*AquaSense, Business Model Canvas/,
      })
      .first(),
  ).toBeVisible()

  // Back to the seeded state: AquaSense without the canvas.
  await page.goto('/admin/module')
  await hydrated(page)
  await page.getByText(/^Business Model Canvas: für \d+ von \d+ Teams freigeschaltet$/).click()
  await page.getByLabel('AquaSense: Business Model Canvas').uncheck()
  await expect(
    page.getByText('„Business Model Canvas“ ist für AquaSense ausgeschaltet.'),
  ).toBeVisible()
})
