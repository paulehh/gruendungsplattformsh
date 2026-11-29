import type { H3Event } from 'h3'
import type { DownloadFile } from '../services/download'
import { downloadHeaders } from '../services/download'

/** Sends a generated file as attachment (`nosniff`, `no-store`); return the result from the handler. */
export function sendDownload(event: H3Event, file: DownloadFile): Buffer {
  setResponseHeaders(event, downloadHeaders(file))
  return file.body
}
