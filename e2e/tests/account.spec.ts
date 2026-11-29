import { expect, test } from '@playwright/test'
import {
  expectNoAxeViolations,
  hydrated,
  latestMailTo,
  linkIn,
  PASSWORD,
  signIn,
  signOut,
  totp,
} from './helpers'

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

/** Jana Krüger is a founder in Nordstadt (GreenLoop) and in Südhafen (ByteBäckerei). */
const TWO_ORGANIZATIONS = 'jana@verbund.example'

test('a person in two organizations switches between them (I7)', async ({ page }) => {
  await signIn(page, TWO_ORGANIZATIONS)
  const header = page.getByRole('banner')
  await expect(header.getByRole('link', { name: /^Gründungszentrum Nordstadt/ })).toBeVisible()

  await header.getByRole('button', { name: 'Organisation wechseln' }).click()
  const dialog = page.getByRole('dialog', { name: 'Organisation wechseln' })
  await expect(dialog.getByText('Aktuell')).toBeVisible()
  await expectNoAxeViolations(page, 'organization switch dialog')
  await dialog.getByRole('button', { name: 'Wechseln: Startup Service Südhafen' }).click()

  await page.waitForURL((url) => url.pathname === '/')
  await hydrated(page)
  await expect(header.getByRole('link', { name: /^Startup Service Südhafen/ })).toBeVisible()
  // Data of the other organization: the own team there.
  expect(
    ((await (await page.request.get('/api/me')).json()) as { teams: Array<{ name: string }> })
      .teams,
  ).toEqual([expect.objectContaining({ name: 'ByteBäckerei' })])

  // Back on "Mein Konto".
  await page.goto('/konto')
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 2, name: 'Organisationen' })).toBeVisible()
  await page
    .getByRole('main')
    .getByRole('button', { name: 'Wechseln: Gründungszentrum Nordstadt' })
    .click()
  await page.waitForURL((url) => url.pathname === '/')
  await hydrated(page)
  await expect(header.getByRole('link', { name: /^Gründungszentrum Nordstadt/ })).toBeVisible()
})

test('nobody switches into an organization they do not belong to', async ({ page }) => {
  await signIn(page, 'team@nordstadt.example')
  await expect(
    page.getByRole('banner').getByRole('button', { name: 'Organisation wechseln' }),
  ).toHaveCount(0)
  const me = (await (await page.request.get('/api/me')).json()) as {
    organization: { id: string }
    organizations: unknown[]
  }
  expect(me.organizations).toHaveLength(1)
  // Any other organization id is refused – existence is not revealed.
  const foreign = await page.request.put('/api/account/organization', {
    data: { organizationId: '00000000-0000-4000-8000-000000000000' },
  })
  expect(foreign.status()).toBe(404)
})

test('two-factor sign-in with an authenticator app and backup codes (I5)', async ({ page }) => {
  await signIn(page, FOUNDER)
  await page.goto('/konto')
  await hydrated(page)
  const card = page.locator('.ui-card', {
    has: page.getByRole('heading', { name: 'Zwei-Faktor-Anmeldung' }),
  })
  await expect(card.getByText('Ausgeschaltet')).toBeVisible()
  await card.getByRole('button', { name: 'Einrichten' }).click()
  await card.getByLabel('Aktuelles Passwort').fill('falsch-falsch-falsch')
  await card.getByRole('button', { name: 'Weiter' }).click()
  await expect(card.getByText('Das Passwort stimmt nicht.')).toBeVisible()
  await card.getByLabel('Aktuelles Passwort').fill(PASSWORD)
  await card.getByRole('button', { name: 'Weiter' }).click()

  await expect(card.getByRole('img', { name: /QR-Code zum Einrichten/ })).toBeVisible()
  await expectNoAxeViolations(page, 'two-factor setup')
  const key = (await card.locator('.account-2fa__key code').innerText()).replace(/\s/g, '')
  await card.getByLabel('Code aus der App').fill('000000')
  await card.getByRole('button', { name: 'Code bestätigen' }).click()
  await expect(card.getByText('Der Code stimmt nicht.')).toBeVisible()
  await card.getByLabel('Code aus der App').fill(totp(key))
  await card.getByRole('button', { name: 'Code bestätigen' }).click()
  await expect(page.getByText('Die Zwei-Faktor-Anmeldung ist eingeschaltet.')).toBeVisible()
  const codes = card.getByRole('list', { name: 'Backup-Codes' }).getByRole('listitem')
  await expect(codes).toHaveCount(10)
  const backupCode = await codes.first().innerText()
  await card.getByRole('button', { name: 'Fertig' }).click()
  await expect(card.getByText('Eingeschaltet')).toBeVisible()

  // Sign-in now asks for the code.
  await signOut(page)
  await page.getByLabel('E-Mail-Adresse').fill(FOUNDER)
  await page.getByLabel('Passwort').fill(PASSWORD)
  await page.getByRole('button', { name: 'Anmelden' }).click()
  await expect(page).toHaveURL(/\/anmeldung\/zweiter-faktor/)
  await hydrated(page)
  await expectNoAxeViolations(page, 'second factor')
  // Without the code there is no session yet.
  expect(await (await page.request.get('/api/me')).text()).toBe('')
  await page.getByLabel('Code aus der App').fill('123')
  await page.getByRole('button', { name: 'Bestätigen', exact: true }).click()
  await expect(page.getByText('Bitte geben Sie die sechs Ziffern aus der App ein.')).toBeVisible()
  await page.getByLabel('Code aus der App').fill(totp(key))
  await page.getByRole('button', { name: 'Bestätigen', exact: true }).click()
  await page.waitForURL((url) => url.pathname === '/')
  await hydrated(page)

  // A backup code works once.
  for (const attempt of ['first', 'second'] as const) {
    await signOut(page)
    await page.getByLabel('E-Mail-Adresse').fill(FOUNDER)
    await page.getByLabel('Passwort').fill(PASSWORD)
    await page.getByRole('button', { name: 'Anmelden' }).click()
    await expect(page).toHaveURL(/\/anmeldung\/zweiter-faktor/)
    await hydrated(page)
    await page.getByRole('button', { name: 'Stattdessen einen Backup-Code verwenden' }).click()
    await page.getByLabel('Backup-Code').fill(backupCode)
    await page.getByRole('button', { name: 'Bestätigen', exact: true }).click()
    if (attempt === 'first') {
      await page.waitForURL((url) => url.pathname === '/')
      await hydrated(page)
    } else {
      await expect(page.getByText('schon verwendet')).toBeVisible()
      await page.getByRole('button', { name: 'Stattdessen den Code aus der App verwenden' }).click()
      await page.getByLabel('Code aus der App').fill(totp(key))
      await page.getByRole('button', { name: 'Bestätigen', exact: true }).click()
      await page.waitForURL((url) => url.pathname === '/')
      await hydrated(page)
    }
  }

  // Switch it off again.
  await page.goto('/konto')
  await hydrated(page)
  await card.getByRole('button', { name: 'Ausschalten' }).click()
  await card.getByLabel('Aktuelles Passwort').fill(PASSWORD)
  await card.getByRole('button', { name: 'Weiter' }).click()
  await expect(page.getByText('Die Zwei-Faktor-Anmeldung ist ausgeschaltet.')).toBeVisible()
  await expect(card.getByText('Ausgeschaltet')).toBeVisible()
  await signOut(page)
  await signIn(page, FOUNDER)
})
