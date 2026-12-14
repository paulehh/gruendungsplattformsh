import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, latestMailTo, linkIn, signIn } from './helpers'

/**
 * English interface (M7): browser language before sign-in, language of an
 * invitation, switching in the header and under "My account", and the
 * organization's default language. Südhafen's admin is not used by other
 * browser tests; every change is undone at the end.
 */
const ADMIN = 'admin@suedhafen.example'

test('before sign-in the browser language decides; the switch is kept (M7)', async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: 'en-GB' })
  const page = await context.newPage()
  await page.goto('/login')
  await hydrated(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB')
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  await expect(page.getByLabel('E-mail address')).toBeVisible()
  await expectNoAxeViolations(page, 'sign-in page in English')

  await page.getByRole('button', { name: 'Deutsch' }).click()
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de-DE')
  await page.reload()
  await hydrated(page)
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible()
  await context.close()
})

test('an invitation in English: the new person works in English and switches (M7)', async ({
  page,
  browser,
}) => {
  const email = `english-${Date.now().toString(36)}@beispiel.example`
  const name = 'Sam Taylor'

  await signIn(page, ADMIN)
  await page.goto('/admin/nutzer')
  await hydrated(page)
  const sent = new Date(Date.now() - 1000)
  await page.getByRole('button', { name: 'Person einladen' }).first().click()
  const invite = page.getByRole('dialog', { name: 'Person einladen' })
  await invite.getByLabel('E-Mail-Adresse').fill(email)
  await invite.getByLabel('Sprache').selectOption('en')
  await invite.getByRole('button', { name: 'Einladung senden' }).click()
  await expect(page.getByLabel('Einladungslink')).toBeVisible()

  const mail = await latestMailTo(
    email,
    'Invitation to the Startup Platform – Startup Service Südhafen',
    sent,
  )
  expect(mail).toContain('invites you')
  expect(mail).not.toContain('Hallo')

  // The browser speaks German: the invitation page does, too – the account then English.
  const invited = await browser.newContext()
  const invitedPage = await invited.newPage()
  await invitedPage.goto(linkIn(mail))
  await hydrated(invitedPage)
  await invitedPage.getByLabel('Vor- und Nachname').fill(name)
  await invitedPage.getByLabel('Passwort festlegen').fill('ein-sicheres-passwort')
  await invitedPage.getByLabel('Passwort wiederholen').fill('ein-sicheres-passwort')
  await invitedPage.getByRole('button', { name: 'Zugang einrichten' }).click()
  await invitedPage.waitForURL((url) => url.pathname === '/')
  await hydrated(invitedPage)
  await expect(invitedPage.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible()
  await expect(invitedPage.getByRole('heading', { level: 1 })).toHaveText('Hello Sam')
  await expect(invitedPage.locator('html')).toHaveAttribute('lang', 'en-GB')
  await expectNoAxeViolations(invitedPage, 'dashboard in English')

  // Header switch: saved in the account, also after a reload.
  await invitedPage.getByRole('button', { name: 'Deutsch' }).click()
  await expect(invitedPage.getByRole('button', { name: 'Abmelden', exact: true })).toBeVisible()
  await invitedPage.reload()
  await hydrated(invitedPage)
  await expect(invitedPage.getByRole('button', { name: 'Abmelden', exact: true })).toBeVisible()

  // Back to English under "Mein Konto".
  await invitedPage.goto('/konto')
  await hydrated(invitedPage)
  await invitedPage.getByLabel('Sprache der Plattform').selectOption('en')
  await invitedPage.getByRole('button', { name: 'Sprache speichern' }).click()
  await expect(invitedPage.getByText('Your language has been saved.')).toBeVisible()
  await expect(invitedPage.getByRole('heading', { level: 1 })).toHaveText('My account')
  await expectNoAxeViolations(invitedPage, 'account in English')

  // Signed out, the sign-in page keeps the language.
  await invitedPage.getByRole('button', { name: 'Sign out', exact: true }).click()
  await invitedPage.waitForURL('**/login')
  await hydrated(invitedPage)
  await expect(invitedPage.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  await invited.close()

  // Clean up: remove the person again.
  await page.reload()
  await hydrated(page)
  await page.getByRole('button', { name: `Entfernen: ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: `${name} entfernen` })
  await dialog.getByLabel('Zur Bestätigung den Namen eingeben').fill(name)
  await dialog.getByRole('button', { name: 'Endgültig entfernen' }).click()
  await expect(page.getByText(`${name} wurde entfernt; das Konto ist gelöscht.`)).toBeVisible()
})

test('the default language of the organization applies to members without a choice (M7)', async ({
  page,
}) => {
  await signIn(page, ADMIN)
  try {
    await page.goto('/admin/erscheinungsbild')
    await hydrated(page)
    await page.getByLabel('Standardsprache der Organisation').selectOption('en')
    await page.getByRole('button', { name: 'Standardsprache speichern' }).click()
    // The admin never chose a language: the page follows the organization.
    await expect(page.getByText('The default language has been saved.')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Branding')
    await expectNoAxeViolations(page, 'branding in English')

    await page.getByLabel('Default language of the organisation').selectOption('de')
    await page.getByRole('button', { name: 'Save default language' }).click()
    await expect(page.getByRole('button', { name: 'Abmelden', exact: true })).toBeVisible()
  } finally {
    // Other tests expect Südhafen in German.
    await page.request.put('/api/admin/branding/locale', { data: { locale: 'de' } })
  }
})
