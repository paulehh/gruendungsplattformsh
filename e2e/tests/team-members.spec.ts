import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Team membership after the invitation (B11): the advisory team adds a
 * founder of the organization to a team, changes the role in the team and
 * takes the person out again. LinguaBridge has no members in the seed; the
 * test leaves it that way.
 */
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER = 'tarek@nordstadt.example'
const NAME = 'Tarek Yilmaz'

async function teamNames(page: Page): Promise<string[]> {
  const response = await page.request.get('/api/me')
  const session = (await response.json()) as { teams: Array<{ name: string }> }
  return session.teams.map((item) => item.name)
}

test('an advisor adds a founder to a team and takes them out again', async ({ page, browser }) => {
  await signIn(page, ADVISOR)
  await page.goto('/teams')
  await hydrated(page)
  await page.getByRole('link', { name: 'LinguaBridge' }).first().click()
  await page.waitForURL(/\/teams\/[0-9a-f-]+/)
  await hydrated(page)
  const members = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Mitglieder', exact: true }) })
    .last()
  await expect(members.getByText('Noch keine Mitglieder')).toBeVisible()

  // Add: only founders who are not in the team yet, with their other teams.
  await members.getByRole('button', { name: 'Person hinzufügen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Person zum Team hinzufügen' })
  const person = dialog.getByLabel('Gründer:in')
  await expect(person.getByRole('option', { name: /Petersen|Schulte|Albers/ })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(dialog.getByText('Bitte wählen Sie eine Person aus.')).toBeVisible()
  await person.selectOption({ label: `${NAME} (${FOUNDER}) – schon in: SolarSense` })
  await dialog.getByLabel('Rolle im Team – optional').fill('Technik')
  await expectNoAxeViolations(page, 'add team member dialog')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText(`${NAME} gehört jetzt zum Team.`)).toBeVisible()
  await expect(members.getByText(`${NAME} · Technik`)).toBeVisible()
  await expectNoAxeViolations(page, 'team members with actions')

  // The founder sees the new team right away, next to the old one.
  const founderContext = await browser.newContext()
  const founderPage = await founderContext.newPage()
  await signIn(founderPage, FOUNDER)
  expect(await teamNames(founderPage)).toEqual(['LinguaBridge', 'SolarSense'])

  // Change the role in the team.
  await members.getByRole('button', { name: `Rolle ändern: ${NAME}` }).click()
  const edit = page.getByRole('dialog', { name: 'Rolle im Team ändern' })
  await expect(edit.getByLabel('Rolle im Team – optional')).toHaveValue('Technik')
  await edit.getByLabel('Rolle im Team – optional').fill('CTO')
  await edit.getByRole('button', { name: 'Speichern' }).click()
  await expect(members.getByText(`${NAME} · CTO`)).toBeVisible()

  // Take the person out again; the browser asks first.
  page.once('dialog', (confirm) => {
    expect(confirm.message()).toContain(`${NAME} aus dem Team LinguaBridge nehmen?`)
    void confirm.accept()
  })
  await members.getByRole('button', { name: `Aus dem Team nehmen: ${NAME}` }).click()
  await expect(page.getByText(`${NAME} gehört nicht mehr zum Team.`)).toBeVisible()
  await expect(members.getByText('Noch keine Mitglieder')).toBeVisible()
  expect(await teamNames(founderPage)).toEqual(['SolarSense'])
  await founderContext.close()
})
