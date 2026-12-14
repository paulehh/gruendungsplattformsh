import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto'
import { Transform } from 'node:stream'
import type { TransformCallback } from 'node:stream'
import { DomainError } from '../../../core/shared/errors'

/**
 * Container of the complete platform backup used for moving to another
 * server (M14, ADR 0027). Explicit imports only – unit-testable.
 *
 *   file    = header, chunk*                      (encrypted, see below)
 *   header  = "GPMIGR01" | salt (16) | nonce prefix (4) | scrypt cost log2 (1)
 *   chunk   = length u32 | final u8 | ciphertext | GCM tag (16)
 *
 * Every chunk is AES-256-GCM with the nonce `prefix | counter u64` and the
 * final flag as additional data: reordering, cutting off the end or a wrong
 * passphrase all fail authentication. The key comes from the passphrase
 * (scrypt). The plain text is gzip of a sequence of records:
 *
 *   record  = kind u8 | name length u16 | name | data length u64 | data
 *
 * with the kinds below and `END` as last record.
 */
export const MAGIC = Buffer.from('GPMIGR01', 'ascii')
const HEADER_LENGTH = MAGIC.length + 16 + 4 + 1
const CHUNK_SIZE = 1024 * 1024
const TAG_LENGTH = 16
const SCRYPT_COST_LOG2 = 15

export const RecordKind = { END: 0, MANIFEST: 1, DATABASE: 2, FILE: 3 } as const
export type RecordKind = (typeof RecordKind)[keyof typeof RecordKind]

export { MIGRATION_PASSPHRASE_MIN as MIN_PASSPHRASE_LENGTH } from '../../shared/schemas'

function archiveError(code: string): DomainError {
  return new DomainError(code, 400)
}

function deriveKey(passphrase: string, salt: Buffer, costLog2: number): Promise<Buffer> {
  const N = 2 ** costLog2
  return new Promise((resolve, reject) =>
    scrypt(passphrase, salt, 32, { N, r: 8, p: 1, maxmem: 256 * N * 8 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )
}

function nonce(prefix: Buffer, counter: bigint): Buffer {
  const value = Buffer.alloc(12)
  prefix.copy(value, 0)
  value.writeBigUInt64BE(counter, 4)
  return value
}

/** Encrypts a byte stream into the container format. */
export function encryptStream(passphrase: string, costLog2 = SCRYPT_COST_LOG2): Transform {
  const salt = randomBytes(16)
  const prefix = randomBytes(4)
  const keyPromise = deriveKey(passphrase, salt, costLog2)
  let pending = Buffer.alloc(0)
  let counter = 0n
  let headerSent = false

  async function seal(stream: Transform, plain: Buffer, final: boolean) {
    const key = await keyPromise
    if (!headerSent) {
      stream.push(Buffer.concat([MAGIC, salt, prefix, Buffer.from([costLog2])]))
      headerSent = true
    }
    const cipher = createCipheriv('aes-256-gcm', key, nonce(prefix, counter))
    const flag = Buffer.from([final ? 1 : 0])
    cipher.setAAD(flag)
    const body = Buffer.concat([cipher.update(plain), cipher.final()])
    const length = Buffer.alloc(4)
    length.writeUInt32BE(body.length)
    stream.push(Buffer.concat([length, flag, body, cipher.getAuthTag()]))
    counter += 1n
  }

  return new Transform({
    transform(chunk: Buffer, _encoding, callback: TransformCallback) {
      pending = Buffer.concat([pending, chunk])
      const work = async () => {
        while (pending.length >= CHUNK_SIZE) {
          const plain = pending.subarray(0, CHUNK_SIZE)
          pending = pending.subarray(CHUNK_SIZE)
          await seal(this, plain, false)
        }
      }
      work().then(() => callback(), callback)
    },
    flush(callback: TransformCallback) {
      seal(this, pending, true).then(() => callback(), callback)
    },
  })
}

/**
 * Decrypts the container format. Fails with `migration_passphrase_wrong`
 * (first chunk does not authenticate), `migration_archive_invalid` or
 * `migration_archive_truncated`.
 */
export function decryptStream(passphrase: string): Transform {
  let buffer = Buffer.alloc(0)
  let key: Buffer | undefined
  let prefix: Buffer | undefined
  let counter = 0n
  let finished = false

  async function drain(stream: Transform) {
    if (!key) {
      if (buffer.length < HEADER_LENGTH) return
      if (!buffer.subarray(0, MAGIC.length).equals(MAGIC)) {
        throw archiveError('migration_archive_invalid')
      }
      const salt = buffer.subarray(MAGIC.length, MAGIC.length + 16)
      prefix = Buffer.from(buffer.subarray(MAGIC.length + 16, MAGIC.length + 20))
      const costLog2 = buffer[MAGIC.length + 20]!
      if (costLog2 < 10 || costLog2 > 20) throw archiveError('migration_archive_invalid')
      key = await deriveKey(passphrase, Buffer.from(salt), costLog2)
      buffer = buffer.subarray(HEADER_LENGTH)
    }
    while (buffer.length >= 5) {
      if (finished) throw archiveError('migration_archive_invalid')
      const length = buffer.readUInt32BE(0)
      if (length > CHUNK_SIZE + 1024) throw archiveError('migration_archive_invalid')
      const total = 5 + length + TAG_LENGTH
      if (buffer.length < total) return
      const flag = buffer.subarray(4, 5)
      const decipher = createDecipheriv('aes-256-gcm', key, nonce(prefix!, counter))
      decipher.setAAD(flag)
      decipher.setAuthTag(buffer.subarray(5 + length, total))
      let plain: Buffer
      try {
        plain = Buffer.concat([decipher.update(buffer.subarray(5, 5 + length)), decipher.final()])
      } catch {
        throw archiveError(
          counter === 0n ? 'migration_passphrase_wrong' : 'migration_archive_invalid',
        )
      }
      buffer = buffer.subarray(total)
      counter += 1n
      if (flag[0] === 1) finished = true
      if (plain.length) stream.push(plain)
    }
  }

  return new Transform({
    transform(chunk: Buffer, _encoding, callback: TransformCallback) {
      buffer = Buffer.concat([buffer, chunk])
      drain(this).then(() => callback(), callback)
    },
    flush(callback: TransformCallback) {
      drain(this).then(() => {
        if (!key) callback(archiveError('migration_archive_invalid'))
        else if (!finished || buffer.length) callback(archiveError('migration_archive_truncated'))
        else callback()
      }, callback)
    },
  })
}

/** Header of one record; the data follows (`length` bytes). */
export function recordHeader(kind: RecordKind, name: string, length: number): Buffer {
  const nameBytes = Buffer.from(name, 'utf8')
  const header = Buffer.alloc(1 + 2 + nameBytes.length + 8)
  header.writeUInt8(kind, 0)
  header.writeUInt16BE(nameBytes.length, 1)
  nameBytes.copy(header, 3)
  header.writeBigUInt64BE(BigInt(length), 3 + nameBytes.length)
  return header
}

export const END_RECORD = recordHeader(RecordKind.END, '', 0)

export interface RecordSink {
  /** Called for every record; `data` yields the record's bytes in pieces. */
  (record: {
    kind: RecordKind
    name: string
    length: number
    data: AsyncIterable<Buffer>
  }): Promise<void>
}

/**
 * Reads records from the (decrypted, gunzipped) stream and hands each one to
 * `sink`, which must consume `data` completely. Stops at `END`.
 */
export async function readRecords(source: AsyncIterable<Buffer>, sink: RecordSink): Promise<void> {
  const iterator = source[Symbol.asyncIterator]()
  let buffer = Buffer.alloc(0)

  async function fill(size: number): Promise<void> {
    while (buffer.length < size) {
      const next = await iterator.next()
      if (next.done) throw archiveError('migration_archive_truncated')
      buffer = Buffer.concat([buffer, next.value])
    }
  }

  async function* body(length: number): AsyncIterable<Buffer> {
    let remaining = length
    while (remaining > 0) {
      if (!buffer.length) await fill(1)
      const piece = buffer.subarray(0, Math.min(remaining, buffer.length))
      buffer = buffer.subarray(piece.length)
      remaining -= piece.length
      yield piece
    }
  }

  for (;;) {
    await fill(3)
    const kind = buffer.readUInt8(0) as RecordKind
    const nameLength = buffer.readUInt16BE(1)
    await fill(3 + nameLength + 8)
    const name = buffer.subarray(3, 3 + nameLength).toString('utf8')
    const length = Number(buffer.readBigUInt64BE(3 + nameLength))
    buffer = buffer.subarray(3 + nameLength + 8)
    if (kind === RecordKind.END) return
    if (!Object.values(RecordKind).includes(kind)) throw archiveError('migration_archive_invalid')
    let consumed = 0
    const counted = (async function* () {
      for await (const piece of body(length)) {
        consumed += piece.length
        yield piece
      }
    })()
    await sink({ kind, name, length, data: counted })
    // Skip what the sink did not read (an early `break` closes `counted`).
    if (consumed < length) for await (const _ of body(length - consumed)) void _
  }
}
