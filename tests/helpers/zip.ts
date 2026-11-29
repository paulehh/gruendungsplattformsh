import { crc32, inflateRawSync } from 'node:zlib'
import { expect } from 'vitest'

/** Reads a ZIP file back via its central directory and checks every CRC (tests only). */
export function readZipRaw(buffer: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>()
  const end = buffer.length - 22
  expect(buffer.readUInt32LE(end)).toBe(0x06054b50)
  const count = buffer.readUInt16LE(end + 10)
  let pointer = buffer.readUInt32LE(end + 16)
  for (let index = 0; index < count; index++) {
    expect(buffer.readUInt32LE(pointer)).toBe(0x02014b50)
    const crc = buffer.readUInt32LE(pointer + 16)
    const compressedSize = buffer.readUInt32LE(pointer + 20)
    const size = buffer.readUInt32LE(pointer + 24)
    const nameLength = buffer.readUInt16LE(pointer + 28)
    const offset = buffer.readUInt32LE(pointer + 42)
    const name = buffer.toString('utf8', pointer + 46, pointer + 46 + nameLength)
    expect(buffer.readUInt32LE(offset)).toBe(0x04034b50)
    const localNameLength = buffer.readUInt16LE(offset + 26)
    const start = offset + 30 + localNameLength + buffer.readUInt16LE(offset + 28)
    const data = inflateRawSync(buffer.subarray(start, start + compressedSize))
    expect(data.length).toBe(size)
    expect(crc32(data)).toBe(crc)
    files.set(name, data)
    pointer += 46 + nameLength
  }
  return files
}

/** Like `readZipRaw`, every entry decoded as UTF-8 text. */
export function readZip(buffer: Buffer): Map<string, string> {
  return new Map([...readZipRaw(buffer)].map(([name, data]) => [name, data.toString('utf8')]))
}
