import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn, signOut } from './helpers'

/**
 * D9: the cheat sheet of the advisory team – short questions and answers,
 * searchable, advisory team only.
 */
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER = 'team@nordstadt.example'
const NEXTCLOUD = 'Wer bekommt Zugriff auf den gemeinsamen Team-Ordner in der Nextcloud?'

const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Hauptnavigation' })

test('advisor looks something up in the cheat sheet and adds a question', async ({ page }) => {
  await signIn(page, ADVISOR)
  await mainNav(page).getByRole('link', { name: 'Spickzettel' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Spickzettel' })).toBeVisible()
  await hydrated(page)
  await expect(page.getByText('5 Fragen', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Team & Organisation' })).toBeVisible()
  // Only the most specific navigation entry is the current page.
  await expect(mainNav(page).getByRole('link', { name: 'Spickzettel' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(mainNav(page).getByRole('link', { name: 'Wissensdatenbank' })).not.toHaveAttribute(
    'aria-current',
  )

  // Answers are folded away until a question is opened.
  const answer = page.getByText('Den Ordner legt die Beratung an')
  await expect(answer).toBeHidden()
  await page.getByText(NEXTCLOUD, { exact: true }).click()
  await expect(answer).toBeVisible()
  await expectNoAxeViolations(page, 'cheat sheet')

  await page.getByRole('searchbox', { name: 'Spickzettel durchsuchen' }).fill('Buchungssystem')
  await page.getByRole('button', { name: 'Suchen' }).click()
  await expect(page.getByText('1 Frage zu „Buchungssystem“')).toBeVisible()
  // Search hits are open right away.
  await expect(page.getByText('mindestens drei Werktage vorher')).toBeVisible()
  await page.getByRole('button', { name: 'Suche zurücksetzen' }).click()
  await expect(page.getByText('5 Fragen', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Frage hinzufügen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Frage hinzufügen' })
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(dialog.getByText('Bitte gib die Frage ein.')).toBeVisible()
  await expectNoAxeViolations(page, 'cheat sheet dialog with errors')
  await dialog
    .getByRole('textbox', { name: 'Frage' })
    .fill('Wo liegt der Schlüssel zum Makerspace?')
  await dialog.getByRole('textbox', { name: 'Antwort' }).fill('Am **Empfang**, gegen Unterschrift.')
  await dialog.getByRole('combobox', { name: 'Kategorie' }).selectOption('Technologie & Produkt')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('„Wo liegt der Schlüssel zum Makerspace?“ gespeichert')).toBeVisible()
  await expect(page.getByText('6 Fragen', { exact: true })).toBeVisible()

  await page.getByText('Wo liegt der Schlüssel zum Makerspace?', { exact: true }).click()
  await expect(page.getByText('gegen Unterschrift')).toBeVisible()
  page.once('dialog', (confirm) => confirm.accept())
  await page
    .getByRole('button', { name: 'Löschen: Wo liegt der Schlüssel zum Makerspace?' })
    .click()
  await expect(page.getByText('Frage gelöscht')).toBeVisible()
  await expect(page.getByText('5 Fragen', { exact: true })).toBeVisible()
  await signOut(page)
})

test('founders neither see nor reach the cheat sheet', async ({ page }) => {
  await signIn(page, FOUNDER)
  await expect(mainNav(page).getByRole('link', { name: 'Wissensdatenbank' })).toBeVisible()
  await expect(mainNav(page).getByRole('link', { name: 'Spickzettel' })).toHaveCount(0)
  await page.goto('/wissen/spickzettel')
  await expect(page.getByText('Kein Zugriff')).toBeVisible()
  await page.goto('/')
  await hydrated(page)
  await signOut(page)
})
