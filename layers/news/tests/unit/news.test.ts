import { describe, expect, it } from 'vitest'
import { expandIpv6, isPublicAddress } from '../../server/services/addresses'
import { parseFeed } from '../../server/services/feed'
import {
  decodeEntities,
  extractLinks,
  htmlToText,
  normalizeUrl,
  pageText,
  truncate,
} from '../../server/services/html'
import { suggestDeadline } from '../../shared/deadline'

describe('address check (SSRF)', () => {
  it('allows public addresses only', () => {
    expect(isPublicAddress('93.184.216.34')).toBe(true)
    expect(isPublicAddress('2a00:1450:4001:82b::200e')).toBe(true)
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '172.20.0.5',
      '192.168.178.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '255.255.255.255',
      '198.51.100.7',
      '::1',
      '::',
      'fe80::1%eth0',
      'fd12:3456::1',
      'ff02::1',
      '2001:db8::1',
      'not-an-address',
    ]) {
      expect(isPublicAddress(address), address).toBe(false)
    }
  })

  it('looks into IPv4 embedded in IPv6', () => {
    expect(isPublicAddress('::ffff:127.0.0.1')).toBe(false)
    expect(isPublicAddress('::ffff:7f00:1')).toBe(false)
    expect(isPublicAddress('64:ff9b::a00:1')).toBe(false)
    expect(isPublicAddress('::ffff:93.184.216.34')).toBe(true)
    expect(isPublicAddress('::127.0.0.1')).toBe(false)
  })

  it('expands IPv6 addresses', () => {
    expect(expandIpv6('::1')).toEqual([0, 0, 0, 0, 0, 0, 0, 1])
    expect(expandIpv6('2001:db8::8:800:200c:417a')).toEqual([
      0x2001, 0xdb8, 0, 0, 0x8, 0x800, 0x200c, 0x417a,
    ])
    expect(expandIpv6('::ffff:1.2.3.4')).toEqual([0, 0, 0, 0, 0, 0xffff, 0x102, 0x304])
    expect(expandIpv6('1::2::3')).toBeNull()
    expect(expandIpv6('1:2:3')).toBeNull()
  })
})

describe('html helpers', () => {
  it('decodes entities', () => {
    expect(decodeEntities('F&ouml;rderung &amp; Gr&uuml;ndung &#8211; &#x20AC;5&nbsp;Mio.')).toBe(
      'Förderung & Gründung – €5 Mio.',
    )
    expect(decodeEntities('&unknown; &#0; &#xD800;')).toBe('&unknown;  ')
  })

  it('turns HTML into text without scripts and markup', () => {
    expect(
      htmlToText(
        '<p>Neue <b>Förderrunde</b></p><script>alert(1)</script><ul><li>Zuschuss</li><li>Coaching</li></ul>',
      ),
    ).toBe('Neue Förderrunde\nZuschuss\nCoaching')
  })

  it('reads the main region of a page', () => {
    const html = `<html><body><nav>Menü Startseite Impressum</nav><main><h1>EXIST-Gründungsstipendium</h1>
      <p>Bewerbungen sind bis zum 31. März 2027 möglich.</p><footer>Kontakt</footer></main></body></html>`
    expect(pageText(html)).toBe(
      'EXIST-Gründungsstipendium\nBewerbungen sind bis zum 31. März 2027 möglich.',
    )
  })

  it('truncates at a word boundary', () => {
    expect(truncate('kurz', 10)).toBe('kurz')
    expect(truncate('Ein ziemlich langer Satz über Förderung', 20)).toBe('Ein ziemlich langer …')
  })

  it('normalizes addresses and drops tracking parameters', () => {
    expect(normalizeUrl('/call?id=4&utm_source=rss#top', 'https://foerderung.example/news/')).toBe(
      'https://foerderung.example/call?id=4',
    )
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('mailto:info@foerderung.example')).toBeNull()
    expect(normalizeUrl('https://user:pass@foerderung.example/')).toBeNull()
  })

  it('extracts the links of a page with their text', () => {
    const html = `<a href="/aufrufe/1">Aufruf: Innovationsgutschein 2027</a>
      <a href='https://andere.example/x?utm_medium=web'><span>Wettbewerb</span> für Start-ups</a>
      <a href="#inhalt">Zum Inhalt springen</a><a href="/aufrufe/">mehr</a>
      <a href="/aufrufe/1">Doppelt: Innovationsgutschein</a><a href="https://foerderung.example/aufrufe">Diese Seite selbst</a>`
    expect(extractLinks(html, 'https://foerderung.example/aufrufe')).toEqual([
      { url: 'https://foerderung.example/aufrufe/1', text: 'Aufruf: Innovationsgutschein 2027' },
      { url: 'https://andere.example/x', text: 'Wettbewerb für Start-ups' },
    ])
  })
})

describe('feed parser', () => {
  const base = 'https://foerderung.example/feed.xml'

  it('reads RSS 2.0', () => {
    const entries = parseFeed(
      `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>Förderung</title>
        <item><title>Neuer Aufruf &amp; mehr</title><link>https://foerderung.example/a?utm_source=rss</link>
          <description><![CDATA[<p>Gefördert werden <b>Gründungen</b> aus Hochschulen.</p>]]></description>
          <pubDate>Mon, 23 Nov 2026 09:00:00 +0100</pubDate></item>
        <item><title>Ohne Link</title><guid isPermaLink="false">abc</guid></item>
        <item><title>Relativ</title><link>/b</link><dc:date>2026-11-20T08:00:00Z</dc:date></item>
      </channel></rss>`,
      base,
    )
    expect(entries).toEqual([
      {
        title: 'Neuer Aufruf & mehr',
        url: 'https://foerderung.example/a',
        excerpt: 'Gefördert werden Gründungen aus Hochschulen.',
        publishedAt: new Date('2026-11-23T08:00:00Z'),
      },
      {
        title: 'Relativ',
        url: 'https://foerderung.example/b',
        excerpt: '',
        publishedAt: new Date('2026-11-20T08:00:00Z'),
      },
    ])
  })

  it('reads Atom and RSS 1.0', () => {
    const atom = parseFeed(
      `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">Wettbewerb &lt;2027&gt;</title>
        <link rel="self" href="https://foerderung.example/self"/><link rel="alternate" href="https://foerderung.example/w"/>
        <summary>Preisgeld 10.000 Euro</summary><updated>2026-11-01T10:00:00Z</updated></entry></feed>`,
      base,
    )
    expect(atom).toEqual([
      {
        title: 'Wettbewerb <2027>',
        url: 'https://foerderung.example/w',
        excerpt: 'Preisgeld 10.000 Euro',
        publishedAt: new Date('2026-11-01T10:00:00Z'),
      },
    ])
    const rdf = parseFeed(
      `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/">
        <item><title>Programm</title><link>https://foerderung.example/p</link></item></rdf:RDF>`,
      base,
    )
    expect(rdf.map((entry) => entry.url)).toEqual(['https://foerderung.example/p'])
  })

  it('refuses entity declarations and other documents', () => {
    const bomb = `<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;">]>
      <rss><channel><item><title>&lol2;</title><link>https://x.example/</link></item></channel></rss>`
    expect(() => parseFeed(bomb, base)).toThrow(
      expect.objectContaining({ code: 'news_feed_invalid' }),
    )
    expect(() => parseFeed('<html><body>Keine Feed-Datei</body></html>', base)).toThrow(
      expect.objectContaining({ code: 'news_feed_invalid' }),
    )
  })
})

describe('deadline suggestion', () => {
  const today = '2026-11-28'

  it('finds the date after a deadline word', () => {
    expect(suggestDeadline('Einreichungsfrist: 15.03.2027', today)).toBe('2027-03-15')
    expect(suggestDeadline('Bewerbungen sind bis zum 31. März 2027 möglich.', today)).toBe(
      '2027-03-31',
    )
    expect(suggestDeadline('Skizzen können bis 1. Sept. 2027 eingereicht werden', today)).toBe(
      '2027-09-01',
    )
    expect(suggestDeadline('Deadline 2027-01-10 (23:59 Uhr)', today)).toBe('2027-01-10')
  })

  it('takes the earliest future deadline and ignores past ones', () => {
    expect(
      suggestDeadline(
        'Stichtag war der 01.10.2026. Nächster Stichtag: 15.02.2027, danach Stichtag 15.06.2027.',
        today,
      ),
    ).toBe('2027-02-15')
  })

  it('suggests nothing without a deadline word or a valid date', () => {
    expect(suggestDeadline('Veröffentlicht am 15.03.2027 in Berlin.', today)).toBeNull()
    expect(suggestDeadline('Frist: 31.02.2027', today)).toBeNull()
    expect(suggestDeadline('Das Programm läuft seit 2019.', today)).toBeNull()
    // The deadline word belongs to another sentence.
    expect(
      suggestDeadline('Die Frist ist abgelaufen. Am 15.03.2027 startet Runde 2.', today),
    ).toBeNull()
  })
})
