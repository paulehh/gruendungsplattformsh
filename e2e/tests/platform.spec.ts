import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, PASSWORD, signIn, signOut, totp } from './helpers'

/** Demo operator of the platform (I8) – member of no organization. */
const OPERATOR = 'betrieb@plattform.example'

test('a platform operator sets up 2FA and creates, renames and deletes an organization (I8)', async ({
  page,
}) => {
  // Members of organizations do not even see the platform area.
  await signIn(page, 'admin@nordstadt.example')
  const response = await page.goto('/plattform')
  expect(response?.status()).toBe(404)
  await page.goto('/')
  await hydrated(page)
  await expect(page.getByRole('link', { name: 'Plattformbetrieb' })).toHaveCount(0)
  await signOut(page)

  // Without a membership the sign-in leads straight to the platform.
  await page.getByLabel('E-Mail-Adresse').fill(OPERATOR)
  await page.getByLabel('Passwort').fill(PASSWORD)
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await page.waitForURL('**/plattform')
  await hydrated(page)
  await expect(
    page.getByText('Bitte richten Sie zuerst die Zwei-Faktor-Anmeldung ein'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Organisation anlegen' })).toHaveCount(0)
  expect((await page.request.get('/api/platform/organizations')).status()).toBe(403)

  const card = page.locator('.ui-card', {
    has: page.getByRole('heading', { name: 'Zwei-Faktor-Anmeldung' }),
  })
  await card.getByRole('button', { name: 'Einrichten' }).click()
  await card.getByLabel('Aktuelles Passwort').fill(PASSWORD)
  await card.getByRole('button', { name: 'Weiter' }).click()
  const key = (await card.locator('.account-2fa__key code').innerText()).replace(/\s/g, '')
  await card.getByLabel('Code aus der App').fill(totp(key))
  await card.getByRole('button', { name: 'Code bestätigen' }).click()
  // The backup codes stay visible although the page switches to the organizations.
  await expect(card.getByRole('list', { name: 'Backup-Codes' }).getByRole('listitem')).toHaveCount(
    10,
  )
  await card.getByRole('button', { name: 'Fertig' }).click()

  const table = page.getByRole('table', { name: /Organisationen der Plattform/ })
  await expect(table.getByRole('rowheader', { name: /Gründungszentrum Nordstadt/ })).toBeVisible()
  // Operators have no "Mein Konto" (no membership): the password is changed here.
  await expect(page.getByRole('button', { name: 'Passwort ändern' })).toBeVisible()
  await expectNoAxeViolations(page, 'platform')

  // Create
  await page.getByRole('button', { name: 'Organisation anlegen' }).click()
  const createDialog = page.getByRole('dialog', { name: 'Organisation anlegen' })
  await createDialog.getByLabel('Name der Organisation').fill('Gründungslabor Westufer')
  await expect(createDialog.getByLabel('Kennung')).toHaveValue('gruendungslabor-westufer')
  await createDialog
    .getByLabel('E-Mail-Adresse der ersten Administrator:in')
    .fill('admin@westufer.example')
  await expectNoAxeViolations(page, 'platform create dialog')
  await createDialog.getByRole('button', { name: 'Anlegen' }).click()
  await expect(
    page.getByText('Die Organisation „Gründungslabor Westufer“ ist angelegt.'),
  ).toBeVisible()
  await expect(page.getByLabel('Einladungslink')).toHaveValue(/\/einladung\//)
  const row = table.getByRole('row', { name: /Gründungslabor Westufer/ })
  await expect(row.getByText('Einladung offen')).toBeVisible()

  // Rename
  await row.getByRole('button', { name: 'Umbenennen: Gründungslabor Westufer' }).click()
  const renameDialog = page.getByRole('dialog', { name: /umbenennen/ })
  await renameDialog.getByLabel('Neuer Name').fill('Gründungslabor Ostufer')
  await renameDialog.getByRole('button', { name: 'Speichern' }).click()
  const renamed = table.getByRole('row', { name: /Gründungslabor Ostufer/ })
  await expect(renamed).toBeVisible()

  // Delete – only with the exact name
  await renamed.getByRole('button', { name: 'Löschen: Gründungslabor Ostufer' }).click()
  const deleteDialog = page.getByRole('dialog', { name: /löschen/ })
  await deleteDialog.getByLabel('Name der Organisation zur Bestätigung').fill('Gründungslabor')
  await deleteDialog.getByRole('button', { name: 'Endgültig löschen' }).click()
  await expect(deleteDialog.getByText('Der Name stimmt nicht überein.')).toBeVisible()
  await deleteDialog
    .getByLabel('Name der Organisation zur Bestätigung')
    .fill('Gründungslabor Ostufer')
  await deleteDialog.getByRole('button', { name: 'Endgültig löschen' }).click()
  await expect(
    page.getByText('Die Organisation „Gründungslabor Ostufer“ ist gelöscht.'),
  ).toBeVisible()
  await expect(table.getByRole('row', { name: /Gründungslabor Ostufer/ })).toHaveCount(0)

  // The protocol keeps every step.
  const protocol = page.getByRole('table', { name: /Protokoll des Plattformbetriebs/ })
  await expect(protocol.getByRole('row', { name: /Organisation gelöscht/ })).toContainText(
    'gelöschte Organisation',
  )
  await expect(protocol.getByRole('row', { name: /Organisation angelegt/ })).toHaveCount(1)

  // Switch 2FA off again (the test database is shared by reruns).
  await card.getByRole('button', { name: 'Ausschalten' }).click()
  await card.getByLabel('Aktuelles Passwort').fill(PASSWORD)
  await card.getByRole('button', { name: 'Weiter' }).click()
  await expect(
    page.getByText('Bitte richten Sie zuerst die Zwei-Faktor-Anmeldung ein'),
  ).toBeVisible()
  await signOut(page)
})
