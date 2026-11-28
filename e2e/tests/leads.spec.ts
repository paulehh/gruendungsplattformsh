import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * Mini-CRM of the founding teams (C1–C3) in the browser: a founder creates a
 * contact, sets up the pipeline, moves the contact without dragging and logs
 * an activity; the advisory team reads it on the team page, read-only.
 */
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER_MEDITRACK = 'team2@nordstadt.example' // Sophie Brandt, MediTrack
const CONTACT = 'Pflegedienst Sonnenschein'

let meditrackId = ''

async function open(page: Page, path: string) {
  await page.goto(path)
  await hydrated(page)
}

test('founders keep contacts and a pipeline of their own', async ({ page }) => {
  await signIn(page, FOUNDER_MEDITRACK)
  await page
    .getByRole('navigation', { name: 'Hauptnavigation' })
    .getByRole('link', { name: 'Kontakte' })
    .click()
  await expect(page).toHaveURL(/\/kontakte\/[0-9a-f-]{36}$/)
  meditrackId = new URL(page.url()).pathname.split('/')[2]!
  await hydrated(page)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Kontakte und Pipeline: MediTrack' }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Noch keine Kontakte' })).toBeVisible()
  await expectNoAxeViolations(page, 'contacts, empty')

  // C1: create a contact; errors stand at the field.
  await page.getByRole('button', { name: 'Kontakt anlegen' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Kontakt anlegen' })
  await dialog.getByLabel('E-Mail-Adresse').fill('kein-at')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(dialog.getByText('Bitte geben Sie einen Namen an.')).toBeVisible()
  await expect(dialog.getByText('Bitte geben Sie eine gültige E-Mail-Adresse an')).toBeVisible()
  await expectNoAxeViolations(page, 'contact dialog with errors')
  await dialog.getByLabel('Name', { exact: true }).fill(CONTACT)
  await dialog.getByLabel('Organisation').fill('Pflegedienst Sonnenschein GmbH')
  await dialog.getByLabel('Art').selectOption({ label: 'Partner' })
  await dialog.getByLabel('E-Mail-Adresse').fill('kontakt@sonnenschein.example')
  await dialog.getByRole('textbox', { name: /^Nächster Schritt –/ }).fill('Pilot besprechen')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText(`Der Kontakt „${CONTACT}“ ist angelegt.`)).toBeVisible()
  const table = page.getByRole('table', { name: 'Kontakte von MediTrack' })
  await expect(table.getByRole('rowheader', { name: CONTACT })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'Nicht in der Pipeline' })).toBeVisible()
  await expectNoAxeViolations(page, 'contacts list')

  // C2: set up the pipeline from the suggestions, without the first stage.
  await page.getByRole('tab', { name: 'Kanban' }).click()
  await expect(page.getByRole('heading', { name: 'Noch keine Pipeline' })).toBeVisible()
  await page.getByRole('button', { name: 'Pipeline einrichten' }).first().click()
  const stages = page.getByRole('dialog', { name: 'Pipeline bearbeiten' })
  await expect(stages.getByLabel('Name der Phase 1')).toHaveValue('Recherche')
  await expectNoAxeViolations(page, 'stages dialog')
  await stages.getByRole('button', { name: 'Entfernen: Recherche' }).click()
  await expect(stages.getByLabel('Name der Phase 1')).toHaveValue('Erstkontakt')
  await stages.getByRole('button', { name: 'Nach unten: Erstkontakt' }).click()
  await expect(stages.getByLabel('Name der Phase 2')).toHaveValue('Erstkontakt')
  await stages.getByRole('button', { name: 'Nach oben: Erstkontakt' }).click()
  await stages.getByRole('button', { name: 'Pipeline speichern' }).click()
  await expect(page.getByText('Die Pipeline ist gespeichert.')).toBeVisible()

  const board = page.getByRole('group', { name: 'Kanban der Pipeline: MediTrack' })
  await expect(board.getByRole('heading', { name: 'Erstkontakt' })).toBeVisible()
  await expect(board.getByRole('heading', { name: 'Nicht in der Pipeline' })).toBeVisible()
  await expectNoAxeViolations(page, 'pipeline board')

  // Moving without dragging (WCAG 2.5.7): the select on the card.
  await board.getByLabel(`Phase ändern: ${CONTACT}`).selectOption({ label: 'Erstkontakt' })
  await expect(page.getByText(`${CONTACT} ist jetzt in Phase „Erstkontakt“.`)).toBeVisible()
  await open(page, `/kontakte/${meditrackId}?ansicht=kanban`)
  const column = page.getByRole('region', { name: 'Erstkontakt' })
  await expect(column.getByRole('link', { name: CONTACT })).toBeVisible()

  // Activities on the contact page.
  await column.getByRole('link', { name: CONTACT }).click()
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 1, name: CONTACT })).toBeVisible()
  await page.getByRole('button', { name: 'Aktivität speichern' }).click()
  await expect(page.getByText('Bitte beschreiben Sie kurz, was passiert ist.')).toBeVisible()
  // Closed dialogs on the page hold fields with the same labels: ask by role.
  await page.getByRole('combobox', { name: 'Art' }).selectOption({ label: 'Treffen' })
  await page
    .getByRole('textbox', { name: 'Was ist passiert?' })
    .fill('Kennenlernen in der Geschäftsstelle.')
  await page.getByRole('button', { name: 'Aktivität speichern' }).click()
  await expect(page.getByText('Die Aktivität ist gespeichert.')).toBeVisible()
  await expect(page.getByText('Kennenlernen in der Geschäftsstelle.')).toBeVisible()
  await expectNoAxeViolations(page, 'contact page')
})

test('advisors read a team’s contacts on the team page', async ({ page }) => {
  expect(meditrackId).not.toBe('')
  await signIn(page, ADVISOR)
  // The navigation entry is for founders; the advisory team uses the team page.
  await expect(
    page
      .getByRole('navigation', { name: 'Hauptnavigation' })
      .getByRole('link', { name: 'Kontakte' }),
  ).toHaveCount(0)

  await open(page, `/teams/${meditrackId}`)
  await page.getByRole('tab', { name: 'Kontakte', exact: true }).click()
  await expect(page.getByText('1 Kontakt (Partner: 1)')).toBeVisible()
  await expectNoAxeViolations(page, 'team page, contacts tab')

  await page.getByRole('link', { name: 'Kontakte öffnen' }).click()
  await hydrated(page)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Kontakte und Pipeline: MediTrack' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kontakt anlegen' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Kanban' }).click()
  const board = page.getByRole('group', { name: 'Kanban der Pipeline: MediTrack' })
  await expect(board.getByRole('link', { name: CONTACT })).toBeVisible()
  await expect(board.getByRole('button', { name: /verschieben/ })).toHaveCount(0)
  await expect(board.getByLabel(`Phase ändern: ${CONTACT}`)).toHaveCount(0)
  await expectNoAxeViolations(page, 'pipeline board, read-only')

  const response = await page.request.post(`/api/leads/teams/${meditrackId}/contacts`, {
    data: { name: 'Von der Beratung' },
  })
  expect(response.status()).toBe(403)
})
