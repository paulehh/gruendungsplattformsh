import type { Server } from 'node:http'
import { createServer } from 'node:http'
import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { expectNoAxeViolations, hydrated, signIn } from './helpers'

/**
 * News und Förderprogramme (H9) in the browser: the advisory team summarizes
 * and forwards a call, adds a feed that the server fetches in the background
 * (a local stand-in, allowed through NEWS_FETCH_PRIVATE_HOSTS), and the
 * founding team finds the forwarded hint on its start page and news page.
 * The browser itself never contacts a source.
 */
const ADVISOR = 'beratung@nordstadt.example'
const FOUNDER_MEDITRACK = 'team2@nordstadt.example' // Sophie Brandt, MediTrack
const FEED_PORT = 3419

const external: string[] = []
let feedServer: Server

test.beforeAll(async () => {
  feedServer = createServer((request, response) => {
    if (request.url === '/feed.xml') {
      response.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' })
      response.end(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>
        <title>E2E-Quelle</title>
        <item><title>E2E-Förderprogramm für Hochschulausgründungen</title>
          <link>http://127.0.0.1:${FEED_PORT}/programm</link>
          <description>Zuschüsse für Ausgründungen. Anträge bis zum 31.12.2099.</description>
          <pubDate>${new Date().toUTCString()}</pubDate></item>
      </channel></rss>`)
    } else if (request.url === '/programm') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      response.end(
        '<html><body><main><p>Gefördert werden Ausgründungen aus Hochschulen mit Zuschüssen für Personal und Material.</p></main></body></html>',
      )
    } else {
      response.writeHead(404).end()
    }
  })
  await new Promise<void>((resolve) => feedServer.listen(FEED_PORT, '127.0.0.1', resolve))
})

test.afterAll(async () => {
  feedServer.closeAllConnections()
  await new Promise<void>((resolve) => feedServer.close(() => resolve()))
  expect(external).toEqual([])
})

test.beforeEach(({ page, baseURL }) => {
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(baseURL!) && !url.startsWith('data:') && !url.startsWith('blob:'))
      external.push(url)
  })
})

async function open(page: Page, path: string) {
  await page.goto(path)
  await hydrated(page)
}

test('advisors summarize a call and forward it to a team', async ({ page }) => {
  await signIn(page, ADVISOR)
  await open(page, '/news')
  await expect(
    page.getByRole('heading', { level: 1, name: 'News und Förderprogramme' }),
  ).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Neu (2)' })).toHaveAttribute('aria-selected', 'true')
  await expectNoAxeViolations(page, 'news inbox')

  const item = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: 'Ideenwettbewerb Klima und Energie' }) })
  await expect(item.getByText('Auszug der Quelle:')).toBeVisible()
  await item
    .getByRole('button', { name: 'Zusammenfassen: Ideenwettbewerb Klima und Energie' })
    .click()
  await expect(
    page.getByText(/Die Zusammenfassung für „Ideenwettbewerb Klima und Energie“ ist fertig/),
  ).toBeVisible()
  await expect(item.getByText('Zusammenfassung:')).toBeVisible()

  await item
    .getByRole('button', { name: 'Weiterleiten: Ideenwettbewerb Klima und Energie' })
    .click()
  const dialog = page.getByRole('dialog', { name: 'An Teams weiterleiten' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Weiterleiten', exact: true }).click()
  await expect(dialog.getByText('Bitte wählen Sie mindestens ein Team.')).toBeVisible()
  await expectNoAxeViolations(page, 'forward dialog with error')
  await dialog.getByLabel('MediTrack').check()
  await dialog.getByLabel('Hinweis für die Teams').fill('Für Ihre Sensorik interessant.')
  await dialog.getByRole('button', { name: 'Weiterleiten', exact: true }).click()
  await expect(page.getByText('An ein Team weitergeleitet.')).toBeVisible()

  // Forwarding takes the item over.
  await page.getByRole('tab', { name: /^Übernommen/ }).click()
  const curated = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: 'Ideenwettbewerb Klima und Energie' }) })
  await expect(curated.getByText('Weitergeleitet an:')).toBeVisible()
  await expect(curated.getByText('MediTrack')).toBeVisible()
  await expectNoAxeViolations(page, 'curated news')
})

test('advisors add a feed that the server fetches in the background', async ({ page }) => {
  await signIn(page, ADVISOR)
  await open(page, '/news/quellen')
  await expect(page.getByRole('heading', { level: 1, name: 'Quellen' })).toBeVisible()
  await expect(
    page.getByText('Nur der Server der Plattform ruft die Quellen ab', { exact: false }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Quelle hinzufügen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Quelle hinzufügen' })
  await dialog.getByLabel('Name').fill('E2E-Feed')
  await dialog.getByLabel('Adresse', { exact: true }).fill(`http://127.0.0.1:${FEED_PORT}/feed.xml`)
  await expectNoAxeViolations(page, 'source dialog')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Die Quelle ist angelegt.', { exact: false })).toBeVisible()
  await expect(page.getByRole('rowheader', { name: /E2E-Feed/ })).toBeVisible()
  await expectNoAxeViolations(page, 'news sources')

  // The job fetches the feed and summarizes the new item; reload until it is there.
  await expect(async () => {
    await open(page, '/news')
    await expect(
      page.getByRole('heading', { name: 'E2E-Förderprogramm für Hochschulausgründungen' }),
    ).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 45_000 })
  const item = page.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: 'E2E-Förderprogramm für Hochschulausgründungen' }),
  })
  await expect(item.getByText('E2E-Feed')).toBeVisible()
  await expect(item.getByText('Frist: 31.12.2099')).toBeVisible()
})

test('founders see what was forwarded to their team', async ({ page }) => {
  await signIn(page, FOUNDER_MEDITRACK)
  const widget = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Förderhinweise für Sie' }),
  })
  await expect(
    widget.getByRole('link', { name: /Ideenwettbewerb Klima und Energie/ }),
  ).toBeVisible()

  await widget.getByRole('link', { name: 'Alle Förderhinweise' }).click()
  await hydrated(page)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Förderhinweise für Ihr Team' }),
  ).toBeVisible()
  await expect(page.getByText('Für Ihre Sensorik interessant.')).toBeVisible()
  // Founders do not get the inbox of the advisory team.
  await expect(page.getByRole('tab', { name: /^Neu/ })).toHaveCount(0)
  await expectNoAxeViolations(page, 'news for founders')

  const response = await page.request.get('/api/news/items')
  expect(response.status()).toBe(403)
})
