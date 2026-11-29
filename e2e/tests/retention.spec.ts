import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Deletion concept (M3): admins delete archived teams for good, after typing
 * the team's name; nobody else can, and active teams cannot be deleted.
 */
const ADMIN = 'admin@nordstadt.example'
const ADVISOR = 'beratung@nordstadt.example'
const NAME = 'Löschprobe'

test('admins delete an archived team with all its data', async ({ page }) => {
  await signIn(page, ADMIN)
  const created = await page.request.post('/api/crm/teams', { data: { name: NAME } })
  expect(created.ok()).toBe(true)
  const { id } = (await created.json()) as { id: string }
  // An active team cannot be deleted.
  expect((await page.request.delete(`/api/teams/${id}`)).status()).toBe(409)
  await page.goto(`/teams/${id}`)
  await hydrated(page)
  await expect(page.getByRole('button', { name: 'Team löschen' })).toHaveCount(0)

  const archived = await page.request.patch(`/api/crm/teams/${id}`, {
    data: { status: 'archived' },
  })
  expect(archived.ok()).toBe(true)
  await page.reload()
  await hydrated(page)
  await page.getByRole('button', { name: 'Team löschen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Team endgültig löschen' })
  await expect(dialog.getByText(`Damit löschen Sie ${NAME} mit allen Daten`)).toBeVisible()
  await expectNoAxeViolations(page, 'delete team dialog')

  const confirmation = dialog.getByLabel('Zur Bestätigung den Namen des Teams eingeben')
  await confirmation.fill('Falscher Name')
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click()
  await expect(dialog.getByText(`Der Name stimmt nicht mit „${NAME}“ überein.`)).toBeVisible()
  await confirmation.fill(NAME)
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click()

  await expect(page).toHaveURL(/\/teams$/)
  await expect(page.getByText(`${NAME} wurde mit allen Daten gelöscht.`)).toBeVisible()
  await expect(page.getByRole('link', { name: NAME, exact: true })).toHaveCount(0)
  expect((await page.request.get(`/api/teams/${id}`)).status()).toBe(404)
})

test('the advisory team cannot delete teams', async ({ page }) => {
  await signIn(page, ADVISOR)
  const teams = (await (await page.request.get('/api/teams')).json()) as Array<{
    id: string
    name: string
  }>
  const meditrack = teams.find((team) => team.name === 'MediTrack')!
  expect((await page.request.delete(`/api/teams/${meditrack.id}`)).status()).toBe(403)
})
