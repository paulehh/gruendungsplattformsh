import { describe, expect, it } from 'vitest'
import { detectDelimiter, MAX_IMPORT_ROWS, parseCsv, parseImport } from '../../shared/import'

describe('parseCsv', () => {
  it('handles quoted fields, doubled quotes, delimiters and line breaks inside quotes', () => {
    const rows = parseCsv('title;body\n"Preise; Rabatte";"Zeile 1\nZeile ""zwei"""\nEinfach;Text\n')
    expect(rows).toEqual([
      ['title', 'body'],
      ['Preise; Rabatte', 'Zeile 1\nZeile "zwei"'],
      ['Einfach', 'Text'],
    ])
  })

  it('detects the delimiter from the header and ignores a BOM, CRLF and empty lines', () => {
    expect(detectDelimiter('a;b;c')).toBe(';')
    expect(detectDelimiter('a,b,c')).toBe(',')
    expect(detectDelimiter('a\tb\tc')).toBe('\t')
    const rows = parseCsv(`${String.fromCharCode(0xfeff)}title,summary\r\n\r\nA,B\r\n`)
    expect(rows).toEqual([
      ['title', 'summary'],
      ['A', 'B'],
    ])
  })

  it('rejects an unterminated quoted field', () => {
    expect(() => parseCsv('title\n"offen')).toThrow()
  })
})

describe('parseImport: csv', () => {
  it('maps German column names and normalizes values', () => {
    const csv = [
      'Titel;Zusammenfassung;Inhalt;Kategorie;Schlagworte;Typ;Link;ID;Dimension;Stufe von;Stufe bis;Status',
      'Marktanalyse;Kurz;"## Start\nText";Kunden & Markt;Markt, Analyse|Markt;Checkliste;;ext-1;Kunde;2;4;Veröffentlicht',
    ].join('\n')
    const { fileError, rows } = parseImport('csv', csv)
    expect(fileError).toBeNull()
    expect(rows).toHaveLength(1)
    expect(rows[0]!.errors).toEqual([])
    expect(rows[0]!.data).toEqual({
      title: 'Marktanalyse',
      summary: 'Kurz',
      body: '## Start\nText',
      category: 'Kunden & Markt',
      tags: ['Markt', 'Analyse'],
      type: 'checklist',
      url: null,
      externalId: 'ext-1',
      status: 'published',
      audience: null,
      link: { dimensionKey: 'customer', levelMin: 2, levelMax: 4 },
    })
  })

  it('reports row errors without dropping the row', () => {
    const csv = [
      'title,type,url,dimensionKey,levelMin,levelMax',
      ',article,,,,',
      'Link ohne Adresse,link,,,,',
      'Böser Link,article,javascript:alert(1),,,',
      'Falsche Stufe,article,,customer,7,3',
      'Stufe ohne Dimension,article,,,2,',
      'Unbekannt,roman,,Kunde!,0,',
    ].join('\n')
    const { rows } = parseImport('csv', csv)
    expect(rows.map((row) => row.errors)).toEqual([
      ['title_required'],
      ['url_required'],
      ['invalid_url'],
      ['invalid_level'],
      ['level_without_dimension'],
      ['invalid_type', 'invalid_level'],
    ])
    expect(rows.every((row) => row.data === null)).toBe(true)
    expect(rows.map((row) => row.row)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('reports file-level problems', () => {
    expect(parseImport('csv', 'summary;body\nA;B').fileError).toBe('missing_title_column')
    expect(parseImport('csv', 'title;body').fileError).toBe('no_rows')
    expect(parseImport('csv', 'title\n"offen').fileError).toBe('unterminated_quote')
    const many = ['title', ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `A${i}`)]
    expect(parseImport('csv', many.join('\n')).fileError).toBe('too_many_rows')
  })
})

describe('parseImport: json', () => {
  it('accepts a list or a wrapper object and tolerant keys', () => {
    const articles = [
      { Titel: 'Eins', tags: ['a', 'b'], levelMin: 3, dimension: 'funding' },
      { title: 'Zwei', schlagworte: 'x; y', type: 'Vorlage', audience: 'Beratungsteam' },
    ]
    for (const content of [
      JSON.stringify(articles),
      JSON.stringify({ exportedAt: 'x', articles }),
    ]) {
      const { fileError, rows } = parseImport('json', content)
      expect(fileError).toBeNull()
      expect(rows[0]!.data).toMatchObject({
        title: 'Eins',
        tags: ['a', 'b'],
        type: 'article',
        // A single level means exactly that level.
        link: { dimensionKey: 'funding', levelMin: 3, levelMax: 3 },
      })
      expect(rows[1]!.data).toMatchObject({
        title: 'Zwei',
        tags: ['x', 'y'],
        type: 'template',
        audience: 'advisors',
        link: null,
      })
    }
  })

  it('links to the whole range when only a dimension is given', () => {
    const { rows } = parseImport('json', JSON.stringify([{ title: 'A', dimensionKey: 'team' }]))
    expect(rows[0]!.data?.link).toEqual({ dimensionKey: 'team', levelMin: 1, levelMax: 9 })
  })

  it('reports invalid files', () => {
    expect(parseImport('json', '{ not json').fileError).toBe('invalid_json')
    expect(parseImport('json', '"text"').fileError).toBe('not_a_list')
    expect(parseImport('json', '{"a": 1}').fileError).toBe('not_a_list')
    expect(parseImport('json', '[]').fileError).toBe('no_rows')
  })

  it('turns non-object entries into row errors', () => {
    const { rows } = parseImport('json', '[42, {"title": "ok"}]')
    expect(rows[0]!.errors).toEqual(['title_required'])
    expect(rows[1]!.errors).toEqual([])
  })
})

describe('parseImport: cheat sheet (D9)', () => {
  it('knows the German names of the type', () => {
    const result = parseImport(
      'json',
      JSON.stringify([
        { title: 'Frage 1', type: 'Spickzettel' },
        { title: 'Frage 2', art: 'Frage' },
        { title: 'Frage 3', type: 'faq' },
      ]),
    )
    expect(result.rows.map((row) => row.data?.type)).toEqual(['faq', 'faq', 'faq'])
  })
})
