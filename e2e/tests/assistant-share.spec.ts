import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn, signOut } from './helpers'

/**
 * Shared conversations (H18): a founder shares a conversation with the own
 * team, a teammate reads it without being able to write, the advisory team
 * does not see it until it is shared with them, and the share can be revoked.
 */
const FOUNDER = 'team@nordstadt.example' // Lena Hoffmann, SolarSense
const TEAMMATE = 'tarek@nordstadt.example' // Tarek Yilmaz, SolarSense
const ADVISOR = 'beratung@nordstadt.example'
const QUESTION = 'Wie finde ich Pilotkund:innen für einen ersten Feldtest?'
/** Sidebar entry of the conversation: its title, then date and share state. */
const ENTRY = new RegExp(`^${QUESTION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)

async function openAssistant(page: Page) {
  await page.goto('/assistent')
  await hydrated(page)
}

const sidebar = (page: Page) =>
  page.getByRole('complementary', { name: 'Bisherige Unterhaltungen' })

test('a founder shares a conversation with the team, read only, and revokes it', async ({
  page,
}) => {
  await signIn(page, FOUNDER)
  await openAssistant(page)
  await page.getByLabel('Deine Frage').fill(QUESTION)
  await page.getByRole('button', { name: 'Senden' }).click()
  await expect(page.getByTestId('draft')).toBeHidden({ timeout: 20_000 })
  await expect(page.getByText('Nur für dich sichtbar.')).toBeVisible()

  await page.getByRole('button', { name: 'Teilen', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Unterhaltung teilen' })
  await expect(dialog).toBeVisible()
  await expectNoAxeViolations(page, 'share dialog')
  await dialog.getByLabel('Meinem Team „SolarSense“').check()
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Die Freigabe ist gespeichert.')).toBeVisible()
  await expect(page.getByText('Geteilt mit: Team „SolarSense“.')).toBeVisible()
  await expect(
    sidebar(page).getByRole('button', { name: ENTRY }).filter({ hasText: 'geteilt' }),
  ).toBeVisible()
  await expectNoAxeViolations(page, 'shared own conversation')
  await signOut(page)

  // The teammate reads it – with the owner's name and without an input.
  await signIn(page, TEAMMATE)
  await openAssistant(page)
  await sidebar(page).getByRole('button', { name: ENTRY }).click()
  await expect(page.getByText('Geteilt von Lena Hoffmann')).toBeVisible()
  const log = page.getByRole('log', { name: 'Verlauf der Unterhaltung' })
  await expect(log.getByText(QUESTION)).toBeVisible()
  await expect(log.getByText('Lena Hoffmann')).toBeVisible()
  await expect(page.getByLabel('Deine Frage')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Teilen', exact: true })).toHaveCount(0)
  await expectNoAxeViolations(page, 'conversation shared with me')
  await signOut(page)

  // Not shared with the advisory team.
  await signIn(page, ADVISOR)
  await openAssistant(page)
  await expect(sidebar(page).getByText(QUESTION)).toHaveCount(0)
  await signOut(page)

  // Revoke: the teammate no longer finds it.
  await signIn(page, FOUNDER)
  await openAssistant(page)
  await sidebar(page).getByRole('button', { name: ENTRY }).click()
  await page.getByRole('button', { name: 'Teilen', exact: true }).click()
  await dialog.getByLabel('Meinem Team „SolarSense“').uncheck()
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Die Unterhaltung ist nicht mehr geteilt.')).toBeVisible()
  await signOut(page)

  await signIn(page, TEAMMATE)
  await openAssistant(page)
  await expect(sidebar(page).getByText(QUESTION)).toHaveCount(0)
  await expect(sidebar(page).getByText('Noch keine. Teilt jemand eine Unterhaltung')).toBeVisible()
})
