import { resolve } from 'node:path'
import { AwsClient } from 'aws4fetch'
import fsDriver from 'unstorage/drivers/fs'
import s3Driver from 'unstorage/drivers/s3'
import { useEnv } from '../env'

/** Mounts the `files` storage: local disk by default, S3-compatible on demand. */
export default defineNitroPlugin(async () => {
  const env = useEnv()
  if (env.STORAGE_DRIVER === 's3') {
    if (!env.S3_ENDPOINT || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
      throw new Error(
        'STORAGE_DRIVER=s3 requires S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY',
      )
    }
    // Create the bucket if it is missing (no-op when it exists).
    try {
      const client = new AwsClient({
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        region: env.S3_REGION,
        service: 's3',
      })
      const response = await client.fetch(`${env.S3_ENDPOINT}/${env.S3_BUCKET}`, { method: 'PUT' })
      if (!response.ok && response.status !== 409) {
        logger.warn('storage.bucket_check_failed', { status: response.status })
      }
    } catch (error) {
      logger.warn('storage.unreachable', { message: (error as Error).message })
    }
    useStorage().mount(
      'files',
      s3Driver({
        endpoint: env.S3_ENDPOINT,
        region: env.S3_REGION,
        bucket: env.S3_BUCKET,
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      }),
    )
  } else {
    useStorage().mount('files', fsDriver({ base: resolve(env.STORAGE_FS_PATH) }))
  }
  logger.info('storage.mounted', { driver: env.STORAGE_DRIVER })
})
