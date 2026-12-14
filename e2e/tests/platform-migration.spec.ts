import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, PASSWORD, signIn, signOut, totp } from './helpers'

/** Demo operator of the platform (I8) – member of no organization. */
const OPERATOR = 'betrieb@plattform.example'

test('an operator switches on maintenance mode and downloads the complete backup (M14)', async ({
  page,
  browser,
}) => {
  // On a platform with accounts the import page explains why it is not available.
  await page.goto('/umzug')
  await hydrated(page)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Umzug: Komplettsicherung einspielen' }),
  ).toBeVisible()
  await expect(page.getByText('Hier kann keine Komplettsicherung eingespielt werden')).toBeVisible()
  await expect(page.getByLabel('Datei der Komplettsicherung')).toHaveCount(0)
  await expectNoAxeViolations(page, 'import page')
  expect(
    (
      await page.request.put('/api/platform/import', {
        data: 'x',
        headers: { 'x-migration-token': 'a' },
      })
    ).status(),
  ).toBe(404)

  await signIn(page, OPERATOR)
  await page.waitForURL('**/plattform')
  await hydrated(page)
  const card = page.locator('.ui-card', {
    has: page.getByRole('heading', { name: 'Zwei-Faktor-Anmeldung' }),
  })
  await card.getByRole('button', { name: 'Einrichten' }).click()
  await card.getByLabel('Aktuelles Passwort').fill(PASSWORD)
  await card.getByRole('button', { name: 'Weiter' }).click()
  const key = (await card.locator('.account-2fa__key code').innerText()).replace(/\s/g, '')
  await card.getByLabel('Code aus der App').fill(totp(key))
  await card.getByRole('button', { name: 'Code bestätigen' }).click()
  await card.getByRole('button', { name: 'Fertig' }).click()

  const section = page.locator('section', {
    has: page.getByRole('heading', { name: 'Umzug auf einen anderen Server' }),
  })
  await expect(section.getByText('Wartungsmodus ist aus')).toBeVisible()
  await expect(section.getByText('Schalte zuerst den Wartungsmodus ein.')).toBeVisible()
  await section.getByRole('button', { name: 'Wartungsmodus einschalten' }).click()
  await expect(section.getByText(/Wartungsmodus ist an/)).toBeVisible()
  await expect(section.getByText('Schalte zuerst den Wartungsmodus ein.')).toHaveCount(0)
  await expectNoAxeViolations(page, 'platform with migration')

  // Members can still read, but nothing changes while the platform moves.
  const member = await browser.newContext()
  const memberPage = await member.newPage()
  await signIn(memberPage, 'admin@nordstadt.example')
  const blocked = await memberPage.request.post('/api/tasks', {
    data: { title: 'Während der Wartung' },
  })
  expect(blocked.status()).toBe(503)
  expect((await blocked.json()).data.code).toBe('maintenance')
  expect((await memberPage.request.get('/api/tasks')).status()).toBe(200)
  await member.close()

  // The passphrase is checked before anything is downloaded.
  await section.getByLabel('Passwort für die Sicherung').fill('zu-kurz')
  await section.getByRole('button', { name: 'Komplettsicherung herunterladen' }).click()
  await expect(section.getByText('Das Passwort braucht mindestens 12 Zeichen.')).toBeVisible()
  await section.getByLabel('Passwort für die Sicherung').fill('ein-langes-passwort-2026')
  await section.getByLabel('Passwort wiederholen').fill('ein-anderes-passwort')
  await section.getByRole('button', { name: 'Komplettsicherung herunterladen' }).click()
  await expect(section.getByText('Die Passwörter stimmen nicht überein.')).toBeVisible()

  await section.getByLabel('Passwort wiederholen').fill('ein-langes-passwort-2026')
  const downloadPromise = page.waitForEvent('download')
  await section.getByRole('button', { name: 'Komplettsicherung herunterladen' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^gruendungsplattform-\d{8}-\d{4}\.gpmig$/)
  const content = await readFile((await download.path())!)
  expect(content.subarray(0, 8).toString('ascii')).toBe('GPMIGR01')
  expect(content.length).toBeGreaterThan(10_000)
  // Encrypted: no plain e-mail address in the file.
  expect(content.includes(Buffer.from('admin@nordstadt.example'))).toBe(false)

  await page.reload()
  await hydrated(page)
  const protocol = page.getByRole('table', { name: /Protokoll des Plattformbetriebs/ })
  await expect(
    protocol.getByRole('row', { name: /Komplettsicherung heruntergeladen/ }),
  ).toHaveCount(1)
  await expect(protocol.getByRole('row', { name: /Wartungsmodus eingeschaltet/ })).toHaveCount(1)

  // Open the platform again and switch 2FA off (the test database is shared by reruns).
  await section.getByRole('button', { name: 'Wartungsmodus ausschalten' }).click()
  await expect(section.getByText('Wartungsmodus ist aus')).toBeVisible()
  await card.getByRole('button', { name: 'Ausschalten' }).click()
  await card.getByLabel('Aktuelles Passwort').fill(PASSWORD)
  await card.getByRole('button', { name: 'Weiter' }).click()
  await expect(page.getByText('Bitte richte zuerst die Zwei-Faktor-Anmeldung ein')).toBeVisible()
  await signOut(page)
})
