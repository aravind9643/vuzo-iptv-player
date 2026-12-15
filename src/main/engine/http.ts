import { Agent, request } from 'undici'
import zlib from 'node:zlib'

export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) VLC/3.0.20 LibVLC/3.0.20'

// Many IPTV servers use self-signed certificates.
export const agent = new Agent({ connect: { rejectUnauthorized: false }, keepAliveTimeout: 10_000 })

export class HttpError extends Error {
  constructor(
    public code: number,
    public server = ''
  ) {
    super(`HTTP ${code}`)
  }
}

export class NetError extends Error {
  constructor(
    message: string,
    public dns = false
  ) {
    super(message)
  }
}

export interface GetResult {
  code: number
  body: Buffer
  ctype: string
  final: string
  server: string
  ms: number
}

export interface GetOptions {
  timeout?: number // seconds
  size?: number // bytes to read at most
  ranged?: boolean
  headers?: Record<string, string>
  /** bytes read so far and the expected total (0 when the server does not say) */
  progress?: (got: number, total: number) => void
}

const header = (h: Record<string, string | string[] | undefined>, k: string): string => {
  const v = h[k]
  return Array.isArray(v) ? v[0] : (v ?? '')
}

/** GET up to `size` bytes, following redirects. Throws HttpError / NetError. */
export async function httpGet(url: string, opts: GetOptions = {}): Promise<GetResult> {
  const { timeout = 10, size = 65536, ranged = true } = opts
  const headers: Record<string, string> = { 'user-agent': UA, accept: '*/*', ...opts.headers }
  if (ranged) headers.range = `bytes=0-${size - 1}`
  const t0 = Date.now()
  const signal = AbortSignal.timeout(timeout * 1000)
  let current = url
  for (let hop = 0; hop < 6; hop++) {
    let res
    try {
      res = await request(current, { dispatcher: agent, headers, signal }) // redirects handled below
    } catch (e) {
      throw toNetError(e)
    }
    const h = res.headers as Record<string, string | string[] | undefined>
    const code = res.statusCode
    if (code >= 300 && code < 400 && header(h, 'location')) {
      await res.body.dump().catch(() => {})
      current = new URL(header(h, 'location'), current).toString()
      continue
    }
    if (code === 416) {
      await res.body.dump().catch(() => {})
      return {
        code,
        body: Buffer.alloc(0),
        ctype: '',
        final: current,
        server: header(h, 'server'),
        ms: Date.now() - t0
      }
    }
    if (code >= 400) {
      await res.body.dump().catch(() => {})
      throw new HttpError(code, header(h, 'server'))
    }
    const chunks: Buffer[] = []
    let got = 0
    const total = Number(header(h, 'content-length')) || 0
    try {
      for await (const chunk of res.body) {
        chunks.push(chunk as Buffer)
        got += (chunk as Buffer).length
        opts.progress?.(got, total)
        if (got >= size) break
      }
    } catch (e) {
      if (!got) throw toNetError(e)
    } finally {
      res.body.destroy()
    }
    let body = Buffer.concat(chunks).subarray(0, size)
    const ms = Date.now() - t0
    if (body[0] === 0x1f && body[1] === 0x8b) {
      try {
        body = zlib.gunzipSync(body, { finishFlush: zlib.constants.Z_SYNC_FLUSH })
      } catch {
        /* keep raw */
      }
    }
    return {
      code,
      body,
      ctype: header(h, 'content-type'),
      final: current,
      server: header(h, 'server'),
      ms
    }
  }
  throw new NetError('too many redirects')
}

function toNetError(e: unknown): NetError {
  const err = e as { code?: string; cause?: { code?: string }; name?: string; message?: string }
  const code = err.code || err.cause?.code || ''
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN')
    return new NetError('server not found (DNS)', true)
  if (
    err.name === 'TimeoutError' ||
    err.name === 'AbortError' ||
    code === 'UND_ERR_HEADERS_TIMEOUT'
  )
    return new NetError('timed out')
  if (code === 'ECONNREFUSED') return new NetError('connection refused')
  if (code === 'ECONNRESET') return new NetError('connection reset')
  return new NetError(err.message || code || 'network error')
}

/** Run `fn` over items with at most `n` at a time. Stops starting new work when `stop()` is true. */
export async function pool<T>(
  items: T[],
  n: number,
  fn: (item: T, i: number) => Promise<void>,
  stop?: () => boolean
): Promise<void> {
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length && !stop?.()) {
      const i = next++
      await fn(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, worker))
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
