import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn, signOut } from './helpers'

/**
 * N1: links to files elsewhere (e.g. the Nextcloud) on teams, tasks and
 * notes. Title and https address only; links open in a new tab.
 */
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER = 'team@nordstadt.example' // Lena Hoffmann, SolarSense

async function openTeam(page: Page, name: string) {
  await page.goto('/teams')
  await hydrated(page)
  await page.getByRole('link', { name }).first().click()
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  await hydrated(page)
}

test('advisor links a file to a team and finds the protocol on a note', async ({ page }) => {
  await signIn(page, ADVISOR)
  await openTeam(page, 'SolarSense')

  const teamLinks = page.getByRole('list', { name: 'Links zu SolarSense' })
  const folder = teamLinks.getByRole('link', { name: /Gemeinsamer Ordner in der Nextcloud/ })
  await expect(folder).toHaveAttribute('target', '_blank')
  await expect(folder).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(teamLinks.getByText('cloud.nordstadt.example')).toBeVisible()

  await page.getByRole('button', { name: 'Link hinzufügen: SolarSense' }).click()
  const dialog = page.getByRole('dialog', { name: 'Link zu einer Datei hinzufügen' })
  await dialog.getByRole('textbox', { name: 'Titel' }).fill('Pitch-Deck')
  await dialog
    .getByRole('textbox', { name: 'Adresse' })
    .fill('http://cloud.nordstadt.example/s/pitch')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(dialog.getByText('mit https:// beginnt')).toBeVisible()
  await expectNoAxeViolations(page, 'link dialog with error')

  await dialog
    .getByRole('textbox', { name: 'Adresse' })
    .fill('https://cloud.nordstadt.example/s/pitch')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Link „Pitch-Deck“ hinzugefügt')).toBeVisible()
  await expect(teamLinks.getByRole('link', { name: /Pitch-Deck/ })).toBeVisible()
  await expectNoAxeViolations(page, 'team overview with links')

  page.once('dialog', (confirm) => confirm.accept())
  await teamLinks.getByRole('button', { name: 'Link entfernen: Pitch-Deck' }).click()
  await expect(page.getByText('Link „Pitch-Deck“ entfernt')).toBeVisible()
  await expect(teamLinks.getByRole('link', { name: /Pitch-Deck/ })).toHaveCount(0)

  await page.getByRole('tab', { name: 'Notizen' }).click()
  await expect(page.getByRole('link', { name: /Gesprächsprotokoll Erstgespräch/ })).toHaveAttribute(
    'href',
    'https://cloud.nordstadt.example/s/protokoll-erstgespraech',
  )
  await expectNoAxeViolations(page, 'notes with links')
  await signOut(page)
})

test('founder sees the team links and adds a link to a task', async ({ page }) => {
  await signIn(page, FOUNDER)
  const widget = page.getByRole('list', { name: 'Links zu SolarSense' })
  await expect(widget.getByRole('link', { name: /Gemeinsamer Ordner/ })).toBeVisible()
  // The team's links are kept by the advisory team.
  await expect(page.getByRole('button', { name: 'Link hinzufügen: SolarSense' })).toHaveCount(0)
  await expect(widget.getByRole('button', { name: /Link entfernen/ })).toHaveCount(0)

  await page.goto('/aufgaben')
  await hydrated(page)
  const task = 'Funktionsprototyp des Sensors im Feldtest'
  await page.getByRole('button', { name: `Link hinzufügen: ${task}` }).click()
  const dialog = page.getByRole('dialog', { name: 'Link zu einer Datei hinzufügen' })
  await dialog.getByRole('textbox', { name: 'Titel' }).fill('Messwerte Feldtest')
  await dialog
    .getByRole('textbox', { name: 'Adresse' })
    .fill('https://cloud.nordstadt.example/s/messwerte')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Link „Messwerte Feldtest“ hinzugefügt')).toBeVisible()

  const links = page.getByRole('list', { name: `Links zu ${task}` })
  await expect(links.getByRole('link', { name: /Messwerte Feldtest/ })).toBeVisible()
  await expectNoAxeViolations(page, 'tasks with links')

  // Only the own link can be removed again.
  const leitfaden = page.getByRole('list', {
    name: 'Links zu Zehn Interviews mit Balkon-Solar-Besitzer:innen führen',
  })
  await expect(leitfaden.getByRole('link', { name: /Interviewleitfaden/ })).toBeVisible()
  await expect(leitfaden.getByRole('button', { name: /Link entfernen/ })).toHaveCount(0)
  page.once('dialog', (confirm) => confirm.accept())
  await links.getByRole('button', { name: 'Link entfernen: Messwerte Feldtest' }).click()
  await expect(page.getByText('Link „Messwerte Feldtest“ entfernt')).toBeVisible()
  await signOut(page)
})
