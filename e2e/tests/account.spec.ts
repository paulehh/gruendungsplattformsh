import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, latestMailTo, linkIn, PASSWORD, signIn } from './helpers'

/** Felix Winter (Südhafen) – no other browser test signs in with this account. */
const FOUNDER = 'team@suedhafen.example'
const TEMPORARY = 'hafen-neu-2026'

test('a forgotten password is reset by e-mail and every old session ends (I4)', async ({
  page,
  browser,
}) => {
  // A session on another device that the reset has to end.
  const other = await browser.newContext()
  const otherPage = await other.newPage()
  await signIn(otherPage, FOUNDER)

  const requested = new Date(Date.now() - 1000)
  await page.goto('/login')
  await hydrated(page)
  await page.getByRole('link', { name: 'Passwort vergessen?' }).click()
  await expect(page).toHaveURL(/\/passwort-vergessen$/)
  await hydrated(page)
  await expectNoAxeViolations(page, 'forgot password')
  await page.getByLabel('E-Mail-Adresse').fill(FOUNDER)
  await page.getByRole('button', { name: 'Link anfordern' }).click()
  await expect(page.getByText('E-Mail ist unterwegs')).toBeVisible()

  const mail = await latestMailTo(FOUNDER, 'Neues Passwort für die Gründungsplattform', requested)
  expect(mail).toContain('Guten Tag Felix Winter,')
  const link = linkIn(mail)

  await page.goto(link)
  await expect(page).toHaveURL(/\/passwort-neu\?token=/)
  await hydrated(page)
  await expectNoAxeViolations(page, 'new password')
  await page.getByLabel('Neues Passwort', { exact: true }).fill('zu-kurz')
  await page.getByRole('button', { name: 'Passwort speichern' }).click()
  await expect(page.getByText('Das Passwort muss mindestens 10 Zeichen lang sein.')).toBeVisible()
  await page.getByLabel('Neues Passwort', { exact: true }).fill(TEMPORARY)
  await page.getByLabel('Neues Passwort wiederholen').fill(TEMPORARY)
  await page.getByRole('button', { name: 'Passwort speichern' }).click()
  await expect(page).toHaveURL(/\/login\?passwort=neu$/)
  await expect(page.getByText('Neues Passwort gespeichert')).toBeVisible()

  // The link works once only.
  await page.goto(link)
  await hydrated(page)
  await expect(page.getByText('Der Link ist nicht mehr gültig')).toBeVisible()

  // The other device was signed out.
  await otherPage.reload()
  await expect(otherPage).toHaveURL(/\/login/)
  await other.close()

  // The old password no longer works, the new one does.
  await page.goto('/login')
  await hydrated(page)
  await page.getByLabel('E-Mail-Adresse').fill(FOUNDER)
  await page.getByLabel('Passwort').fill(PASSWORD)
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await expect(page.getByText('Anmeldung fehlgeschlagen')).toBeVisible()
  await page.getByLabel('Passwort').fill(TEMPORARY)
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
  await hydrated(page)

  // Back to the demo password on "Mein Konto".
  await page.getByRole('link', { name: /^Felix Winter Gründer:in – Mein Konto$/ }).click()
  await expect(page).toHaveURL(/\/konto$/)
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Mein Konto' })).toBeVisible()
  await expectNoAxeViolations(page, 'account')
  await page.getByLabel('Aktuelles Passwort').fill('nicht-das-passwort')
  await page.getByLabel('Neues Passwort', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Neues Passwort wiederholen').fill(PASSWORD)
  await page.getByRole('button', { name: 'Passwort ändern' }).click()
  await expect(page.getByText('Das Passwort stimmt nicht.')).toBeVisible()
  await page.getByLabel('Aktuelles Passwort').fill(TEMPORARY)
  await page.getByRole('button', { name: 'Passwort ändern' }).click()
  await expect(page.getByText('Ihr Passwort ist geändert.')).toBeVisible()
})

test('the own name is changed on "Mein Konto"', async ({ page }) => {
  await signIn(page, FOUNDER)
  await page.goto('/konto')
  await hydrated(page)
  const name = page.getByLabel('Name', { exact: true })
  await name.fill('')
  await page.getByRole('button', { name: 'Name speichern' }).click()
  await expect(page.getByText('Bitte geben Sie Ihren Namen ein.')).toBeVisible()
  await name.fill('Felix M. Winter')
  await page.getByRole('button', { name: 'Name speichern' }).click()
  await expect(page.getByText('Ihr Name ist gespeichert.')).toBeVisible()
  await expect(page.getByRole('link', { name: /^Felix M\. Winter Gründer:in/ })).toBeVisible()
  await name.fill('Felix Winter')
  await page.getByRole('button', { name: 'Name speichern' }).click()
  await expect(page.getByRole('link', { name: /^Felix Winter Gründer:in/ })).toBeVisible()
})
