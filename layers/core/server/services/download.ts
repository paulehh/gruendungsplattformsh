/**
 * A generated file that goes to the browser as download. The name must be
 * plain ASCII (see `fileSlug` in shared/text.ts).
 */
export interface DownloadFile {
  body: Buffer
  mime: string
  fileName: string
}

export const ZIP_MIME = 'application/zip'
export const JSON_MIME = 'application/json; charset=utf-8'

/**
 * Response headers for a download: always an attachment, never sniffed,
 * never cached (exports contain personal data).
 */
export function downloadHeaders(file: DownloadFile): Record<string, string> {
  if (!/^[\w.-]+$/.test(file.fileName)) throw new Error('Download file names must be ASCII')
  return {
    'Content-Type': file.mime,
    'Content-Length': String(file.body.length),
    'Content-Disposition': `attachment; filename="${file.fileName}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  }
}
