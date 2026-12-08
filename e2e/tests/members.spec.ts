import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, latestMailTo, linkIn, signIn } from './helpers'

/**
 * Whole life cycle of a person (I1, I9): invite, send again, accept with the
 * new link, remove for good. The person exists only in this test.
 */
const ADMIN = 'admin@nordstadt.example'

test('an admin resends an invitation and removes the person again (I9)', async ({
  page,
  browser,
}) => {
  const email = `neu-${Date.now().toString(36)}@beispiel.example`
  const name = 'Nora Neumann'

  await signIn(page, ADMIN)
  await page.goto('/admin/nutzer')
  await hydrated(page)
  await page.getByRole('button', { name: 'Person einladen' }).first().click()
  const invite = page.getByRole('dialog', { name: 'Person einladen' })
  await invite.getByLabel('E-Mail-Adresse').fill(email)
  await invite.getByRole('button', { name: 'Einladung senden' }).click()
  const firstLink = await page.getByLabel('Einladungslink').inputValue()

  // Send again: a new link, the old one stops working.
  const resent = new Date(Date.now() - 1000)
  await page.getByRole('button', { name: `Erneut senden: ${email}` }).click()
  await expect(page.getByText(`Neuer Link an ${email} gesendet`)).toBeVisible()
  const secondLink = await page.getByLabel('Einladungslink').inputValue()
  expect(secondLink).not.toBe(firstLink)
  const mail = await latestMailTo(
    email,
    'Einladung zur Gründungsplattform – Gründungszentrum Nordstadt',
    resent,
  )
  expect(mail).toContain('Katrin Albers lädt dich ein')
  expect(linkIn(mail)).toBe(secondLink)

  const invited = await browser.newContext()
  const invitedPage = await invited.newPage()
  await invitedPage.goto(firstLink)
  await hydrated(invitedPage)
  await expect(invitedPage.getByText('Diese Einladung ist nicht mehr gültig')).toBeVisible()
  await invitedPage.goto(secondLink)
  await hydrated(invitedPage)
  await invitedPage.getByLabel('Vor- und Nachname').fill(name)
  await invitedPage.getByLabel('Passwort festlegen').fill('ein-sicheres-passwort')
  await invitedPage.getByLabel('Passwort wiederholen').fill('ein-sicheres-passwort')
  await invitedPage.getByRole('button', { name: 'Zugang einrichten' }).click()
  await invitedPage.waitForURL((url) => url.pathname === '/')
  await hydrated(invitedPage)

  // Remove for good.
  await page.reload()
  await hydrated(page)
  await page.getByRole('button', { name: `Entfernen: ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: `${name} entfernen` })
  await expect(dialog.getByText('bleibt erhalten – ohne ihren Namen')).toBeVisible()
  await expectNoAxeViolations(page, 'remove member dialog')
  await dialog.getByLabel('Zur Bestätigung den Namen eingeben').fill('Nora')
  await dialog.getByRole('button', { name: 'Endgültig entfernen' }).click()
  await expect(dialog.getByText('Der Name stimmt nicht überein.')).toBeVisible()
  await dialog.getByLabel('Zur Bestätigung den Namen eingeben').fill(name)
  await dialog.getByRole('button', { name: 'Endgültig entfernen' }).click()
  await expect(page.getByText(`${name} wurde entfernt; das Konto ist gelöscht.`)).toBeVisible()
  await expect(page.getByRole('rowheader', { name: new RegExp(name) })).toHaveCount(0)

  // The removed person is signed out everywhere.
  await invitedPage.reload()
  await expect(invitedPage).toHaveURL(/\/login/)
  await invited.close()

  await page.goto('/admin/protokoll')
  await hydrated(page)
  await expect(page.getByText('Person entfernt').first()).toBeVisible()
  await expect(page.getByText('Einladung erneut gesendet').first()).toBeVisible()
})
