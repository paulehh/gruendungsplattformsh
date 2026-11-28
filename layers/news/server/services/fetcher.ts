import type { LookupAddress } from 'node:dns'
import { lookup as dnsLookup } from 'node:dns'
import type { IncomingMessage } from 'node:http'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { LookupFunction } from 'node:net'
import { isIP } from 'node:net'
import type { Transform } from 'node:stream'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { isPublicAddress } from './addresses'

/**
 * The only way the news module reaches a foreign server (ADR 0019): https
 * only, every resolved address checked before the connection is made (also
 * after redirects and DNS changes), time and size limited, text types only.
 */

export const FETCH_ERROR_CODES = [
  'news_fetch_disabled',
  'news_fetch_invalid_url',
  'news_fetch_blocked',
  'news_fetch_timeout',
  'news_fetch_too_large',
  'news_fetch_type',
  'news_fetch_status',
  'news_fetch_redirects',
  'news_fetch_failed',
] as const
export type FetchErrorCode = (typeof FETCH_ERROR_CODES)[number]

export class FetchError extends Error {
  readonly code: FetchErrorCode
  constructor(code: FetchErrorCode) {
    super(code)
    this.name = 'FetchError'
    this.code = code
  }
}

export interface FetchOptions {
  /** What the caller wants to read; decides the `Accept` header. */
  accept: 'feed' | 'html'
  etag?: string | null
  lastModified?: string | null
}

export interface FetchResult {
  /** 304: unchanged since `etag`/`lastModified` – `body` is empty. */
  status: 200 | 304
  /** Address after redirects. */
  url: string
  contentType: string
  body: string
  etag: string | null
  lastModified: string | null
}

export type Fetcher = (url: string, options: FetchOptions) => Promise<FetchResult>

export interface FetcherConfig {
  enabled: boolean
  /** Hosts that may resolve to internal addresses and may use `http:` (lower case). */
  privateHosts: readonly string[]
  timeoutMs?: number
  maxBytes?: number
  maxRedirects?: number
}

const USER_AGENT = 'Gruendungsplattform-News/1.0'
const ACCEPT = {
  feed: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, text/html;q=0.5',
  html: 'text/html, application/xhtml+xml;q=0.9, text/plain;q=0.5',
}
const TEXT_TYPES =
  /^(text\/[a-z0-9.+-]+|application\/(rss\+xml|atom\+xml|rdf\+xml|xml|xhtml\+xml))$/i

const BLOCKED = Symbol('blocked')

function blockedError(): NodeJS.ErrnoException {
  const error: NodeJS.ErrnoException & { [BLOCKED]?: true } = new Error('address blocked')
  error.code = 'ENOTFOUND'
  error[BLOCKED] = true
  return error
}

/** DNS lookup that refuses internal addresses – the check happens at connect time. */
function guardedLookup(allowPrivate: boolean): LookupFunction {
  return (hostname, options, callback) => {
    dnsLookup(hostname, { all: true, family: options.family ?? 0 }, (error, addresses) => {
      if (error) return callback(error, '', 0)
      const list = addresses as LookupAddress[]
      if (!list.length || (!allowPrivate && list.some((entry) => !isPublicAddress(entry.address))))
        return callback(blockedError(), '', 0)
      if (options.all) return callback(null, list)
      return callback(null, list[0]!.address, list[0]!.family)
    })
  }
}

function charsetOf(contentType: string, head: Buffer): string {
  const declared = contentType.match(/charset\s*=\s*"?([\w-]+)/i)?.[1]
  if (declared) return declared
  const start = head.subarray(0, 1024).toString('latin1')
  return (
    start.match(/<\?xml[^>]*encoding\s*=\s*["']([\w-]+)["']/i)?.[1] ??
    start.match(/<meta[^>]*charset\s*=\s*["']?([\w-]+)/i)?.[1] ??
    'utf-8'
  )
}

function decode(body: Buffer, contentType: string): string {
  try {
    return new TextDecoder(charsetOf(contentType, body)).decode(body)
  } catch {
    return new TextDecoder('utf-8').decode(body)
  }
}

function decompressor(encoding: string | undefined): Transform | null | 'unsupported' {
  const value = (encoding ?? '').trim().toLowerCase()
  if (!value || value === 'identity') return null
  if (value === 'gzip' || value === 'x-gzip') return createGunzip()
  if (value === 'deflate') return createInflate()
  if (value === 'br') return createBrotliDecompress()
  return 'unsupported'
}

export function createFetcher(config: FetcherConfig): Fetcher {
  const timeoutMs = config.timeoutMs ?? 15_000
  const maxBytes = config.maxBytes ?? 2 * 1024 * 1024
  const maxRedirects = config.maxRedirects ?? 3
  const privateHosts = new Set(config.privateHosts.map((host) => host.toLowerCase()))

  /** Validates an address; returns the URL and whether internal addresses are allowed. */
  function check(address: string): { url: URL; allowPrivate: boolean } {
    let url: URL
    try {
      url = new URL(address)
    } catch {
      throw new FetchError('news_fetch_invalid_url')
    }
    if (url.username || url.password) throw new FetchError('news_fetch_invalid_url')
    const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
    const allowPrivate = privateHosts.has(host)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && allowPrivate)) {
      throw new FetchError('news_fetch_invalid_url')
    }
    // IP literals skip the DNS lookup – check them here.
    if (isIP(host) && !allowPrivate && !isPublicAddress(host)) {
      throw new FetchError('news_fetch_blocked')
    }
    return { url, allowPrivate }
  }

  function once(
    url: URL,
    allowPrivate: boolean,
    options: FetchOptions,
    deadline: number,
  ): Promise<{ response: IncomingMessage; body: Buffer | null }> {
    return new Promise((resolve, reject) => {
      const remaining = deadline - Date.now()
      if (remaining <= 0) return reject(new FetchError('news_fetch_timeout'))
      const headers: Record<string, string> = {
        'user-agent': USER_AGENT,
        accept: ACCEPT[options.accept],
        'accept-encoding': 'gzip, deflate, br',
        'accept-language': 'de, en;q=0.5',
      }
      if (options.etag) headers['if-none-match'] = options.etag
      if (options.lastModified) headers['if-modified-since'] = options.lastModified
      const send = url.protocol === 'https:' ? httpsRequest : httpRequest
      let settled = false
      const fail = (error: FetchError) => {
        if (settled) return
        settled = true
        request.destroy()
        reject(error)
      }
      const timer = setTimeout(() => fail(new FetchError('news_fetch_timeout')), remaining)
      const request = send(
        url,
        { method: 'GET', headers, lookup: guardedLookup(allowPrivate), agent: false },
        (response) => {
          const status = response.statusCode ?? 0
          // Redirects and 304 carry no body we need.
          if ((status >= 300 && status < 400) || status === 304) {
            response.resume()
            clearTimeout(timer)
            settled = true
            return resolve({ response, body: null })
          }
          if (status < 200 || status >= 300) return fail(new FetchError('news_fetch_status'))
          const type = (response.headers['content-type'] ?? '').split(';')[0]!.trim()
          if (type && !TEXT_TYPES.test(type)) return fail(new FetchError('news_fetch_type'))
          const length = Number(response.headers['content-length'] ?? 0)
          if (length > maxBytes) return fail(new FetchError('news_fetch_too_large'))
          const unpack = decompressor(response.headers['content-encoding'])
          if (unpack === 'unsupported') return fail(new FetchError('news_fetch_failed'))
          const stream = unpack ? response.pipe(unpack) : response
          const chunks: Buffer[] = []
          let size = 0
          stream.on('data', (chunk: Buffer) => {
            size += chunk.length
            if (size > maxBytes) {
              unpack?.destroy()
              return fail(new FetchError('news_fetch_too_large'))
            }
            chunks.push(chunk)
          })
          stream.on('error', () => fail(new FetchError('news_fetch_failed')))
          stream.on('end', () => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            resolve({ response, body: Buffer.concat(chunks) })
          })
        },
      )
      request.on('error', (error: Error & { [BLOCKED]?: true }) =>
        fail(new FetchError(error[BLOCKED] ? 'news_fetch_blocked' : 'news_fetch_failed')),
      )
      request.end()
    })
  }

  return async function fetchSource(address, options) {
    if (!config.enabled) throw new FetchError('news_fetch_disabled')
    const deadline = Date.now() + timeoutMs
    let current = address
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      const { url, allowPrivate } = check(current)
      const { response, body } = await once(url, allowPrivate, options, deadline)
      const status = response.statusCode ?? 0
      const header = (name: string) => {
        const value = response.headers[name]
        return typeof value === 'string' ? value : null
      }
      if (status === 304) {
        return {
          status: 304,
          url: url.toString(),
          contentType: '',
          body: '',
          etag: header('etag') ?? options.etag ?? null,
          lastModified: header('last-modified') ?? options.lastModified ?? null,
        }
      }
      if (status >= 300 && status < 400) {
        const location = header('location')
        if (!location) throw new FetchError('news_fetch_status')
        current = new URL(location, url).toString()
        continue
      }
      const contentType = header('content-type') ?? ''
      return {
        status: 200,
        url: url.toString(),
        contentType,
        body: decode(body ?? Buffer.alloc(0), contentType),
        etag: header('etag'),
        lastModified: header('last-modified'),
      }
    }
    throw new FetchError('news_fetch_redirects')
  }
}
