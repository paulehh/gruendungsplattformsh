import { randomBytes } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { describe, expect, it } from 'vitest'
import {
  decryptStream,
  encryptStream,
  END_RECORD,
  readRecords,
  recordHeader,
  RecordKind,
} from '../../server/services/migration-archive'

const PASSPHRASE = 'richtig-langes-passwort'
// Low scrypt cost keeps the tests fast; the format stores the cost.
const COST = 10

async function collect(stream: AsyncIterable<Buffer>): Promise<Buffer> {
  const parts: Buffer[] = []
  for await (const part of stream) parts.push(part)
  return Buffer.concat(parts)
}

async function encrypt(plain: Buffer): Promise<Buffer> {
  return collect(Readable.from([plain]).pipe(encryptStream(PASSPHRASE, COST)))
}

async function decrypt(sealed: Buffer, passphrase = PASSPHRASE): Promise<Buffer> {
  const parts: Buffer[] = []
  await pipeline(Readable.from([sealed]), decryptStream(passphrase), async (source) => {
    for await (const part of source) parts.push(part as Buffer)
  })
  return Buffer.concat(parts)
}

describe('complete backup container (M14)', () => {
  it('round-trips data across several chunks', async () => {
    const plain = randomBytes(2.5 * 1024 * 1024)
    const sealed = await encrypt(plain)
    expect(sealed.subarray(0, 8).toString('ascii')).toBe('GPMIGR01')
    expect(sealed.includes(plain.subarray(0, 64))).toBe(false)
    expect((await decrypt(sealed)).equals(plain)).toBe(true)
  })

  it('round-trips an empty stream', async () => {
    expect((await decrypt(await encrypt(Buffer.alloc(0)))).length).toBe(0)
  })

  it('rejects a wrong passphrase', async () => {
    const sealed = await encrypt(Buffer.from('geheim'))
    await expect(decrypt(sealed, 'falsches-passwort-123')).rejects.toMatchObject({
      code: 'migration_passphrase_wrong',
    })
  })

  it('rejects a file that was cut off or changed', async () => {
    const sealed = await encrypt(randomBytes(1.5 * 1024 * 1024))
    await expect(decrypt(sealed.subarray(0, sealed.length - 100))).rejects.toMatchObject({
      code: 'migration_archive_truncated',
    })
    const changed = Buffer.from(sealed)
    changed[changed.length - 20]! ^= 1
    await expect(decrypt(changed)).rejects.toMatchObject({ code: 'migration_archive_invalid' })
    await expect(decrypt(Buffer.from('kein Archiv, nur Text'))).rejects.toMatchObject({
      code: 'migration_archive_invalid',
    })
  })

  it('reads the records back, also when a reader skips data', async () => {
    const file = randomBytes(5000)
    const stream = Buffer.concat([
      recordHeader(RecordKind.MANIFEST, 'manifest.json', 2),
      Buffer.from('{}'),
      recordHeader(RecordKind.FILE, 'org:datei.pdf', file.length),
      file,
      recordHeader(RecordKind.FILE, 'org:übersprungen', 3),
      Buffer.from('abc'),
      END_RECORD,
    ])
    // Deliver in small pieces, as a network would.
    const pieces = Array.from({ length: Math.ceil(stream.length / 7) }, (_, i) =>
      stream.subarray(i * 7, i * 7 + 7),
    )
    const seen: { name: string; data: Buffer | null }[] = []
    await readRecords(Readable.from(pieces), async (record) => {
      if (record.name === 'org:übersprungen') {
        seen.push({ name: record.name, data: null })
        return
      }
      seen.push({ name: record.name, data: await collect(record.data) })
    })
    expect(seen.map((entry) => entry.name)).toEqual([
      'manifest.json',
      'org:datei.pdf',
      'org:übersprungen',
    ])
    expect(seen[1]!.data!.equals(file)).toBe(true)
  })

  it('notices a record stream without end', async () => {
    const stream = Buffer.concat([recordHeader(RecordKind.FILE, 'a', 10), Buffer.from('12345')])
    await expect(
      readRecords(Readable.from([stream]), async (record) => {
        await collect(record.data)
      }),
    ).rejects.toMatchObject({ code: 'migration_archive_truncated' })
  })
})
