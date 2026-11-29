/**
 * File storage abstraction. The `files` mount is an fs or S3 driver chosen by
 * STORAGE_DRIVER (see server/plugins/storage.ts). Keys are always prefixed
 * with the organization id so that tenants never share a namespace.
 */
function fileKey(organizationId: string, key: string): string {
  if (key.includes('..')) throw new Error('Invalid file key')
  return `${organizationId}:${key.replaceAll('/', ':')}`
}

export async function putFile(organizationId: string, key: string, data: Buffer): Promise<void> {
  await useStorage('files').setItemRaw(fileKey(organizationId, key), data)
}

export async function getFile(organizationId: string, key: string): Promise<Buffer | null> {
  const raw = await useStorage('files').getItemRaw(fileKey(organizationId, key))
  if (raw == null) return null
  return Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer)
}

export async function deleteFile(organizationId: string, key: string): Promise<void> {
  await useStorage('files').removeItem(fileKey(organizationId, key))
}

/**
 * Deletes every file of an organization (I8): all keys carry its id as
 * prefix. Returns the number of deleted files.
 */
export async function deleteOrganizationFiles(organizationId: string): Promise<number> {
  const storage = useStorage('files')
  const keys = await storage.getKeys(`${organizationId}:`)
  for (const key of keys) await storage.removeItem(key)
  return keys.length
}
