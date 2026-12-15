import type { ProbeResult } from '../../shared/types'
import { HttpError, NetError, httpGet } from './http'

export const kbps = (bps: number): string =>
  bps >= 1_000_000 ? `${(bps / 1_000_000).toFixed(1)} Mbps` : `${Math.floor(bps / 1000)} kbps`

const firstUri = (text: string, base: string): string | null => {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line && !line.startsWith('#')) return new URL(line, base).toString()
  }
  return null
}

const empty = (): ProbeResult => ({
  status: 'unknown',
  reason: '',
  code: '',
  ms: '',
  type: '',
  resolution: '',
  bitrate: '',
  codecs: '',
  fps: '',
  variants: '',
  server: '',
  final_url: '',
  segment: ''
})

/** Test one stream: status, response time, type, resolution, bitrate, codecs... */
export async function probe(url: string, timeout = 10): Promise<ProbeResult> {
  const info = empty()
  try {
    const r = await httpGet(url, { timeout })
    Object.assign(info, {
      code: r.code,
      ms: r.ms,
      server: r.server,
      final_url: r.final !== url ? r.final : ''
    })
    const { body } = r
    const ctype = r.ctype.toLowerCase()
    const text = body.toString('utf8').replace(/^[\uFEFF \r\n]+/, '')
    if (text.startsWith('#EXTM3U')) {
      info.type = 'HLS'
      return await hls(info, text, r.final, timeout)
    }
    if (text.slice(0, 800).includes('<MPD')) {
      const heights = [...text.matchAll(/height="(\d+)"/g)].map((m) => +m[1])
      const bw = [...text.matchAll(/bandwidth="(\d+)"/g)].map((m) => +m[1])
      return Object.assign(info, {
        type: 'DASH',
        status: 'ok',
        resolution: heights.length ? `${Math.max(...heights)}p` : '',
        bitrate: bw.length ? kbps(Math.max(...bw)) : '',
        reason: text.includes('ContentProtection')
          ? 'DASH manifest (may be DRM protected)'
          : 'DASH manifest'
      })
    }
    if (body[0] === 0x47 || ctype.includes('mp2t'))
      return Object.assign(info, { type: 'MPEG-TS', status: 'ok', reason: 'live TS stream' })
    const box = body.subarray(4, 8).toString('latin1')
    if (
      ctype.includes('video') ||
      ctype.includes('octet-stream') ||
      box === 'ftyp' ||
      box === 'moov'
    )
      return Object.assign(info, {
        type: ctype.split(';')[0] || 'video',
        status: 'ok',
        reason: 'video data'
      })
    if (r.code === 416)
      return Object.assign(info, { status: 'ok', reason: 'answers (range refused)' })
    return Object.assign(info, {
      status: 'unknown',
      type: ctype.split(';')[0],
      reason: 'not a stream: ' + (ctype || 'unknown type')
    })
  } catch (e) {
    if (e instanceof HttpError) {
      Object.assign(info, { code: e.code, server: e.server })
      if (e.code === 404 || e.code === 410)
        return Object.assign(info, { status: 'dead', reason: `HTTP ${e.code} - not found` })
      if (e.code === 401 || e.code === 403)
        return Object.assign(info, {
          status: 'blocked',
          reason: `HTTP ${e.code} - refused (often region / user-agent lock; may play in an app)`
        })
      if (e.code === 429)
        return Object.assign(info, { status: 'unknown', reason: 'HTTP 429 - too many requests' })
      return Object.assign(info, { status: 'unknown', reason: `HTTP ${e.code}` })
    }
    if (e instanceof NetError)
      return Object.assign(info, {
        status: e.dns ? 'dead' : 'unknown',
        reason: e.message.slice(0, 120)
      })
    return Object.assign(info, {
      status: 'unknown',
      reason: String((e as Error)?.message || e).slice(0, 100)
    })
  }
}

/** HLS: read variants from the master playlist, then follow it to the first segment. */
async function hls(
  info: ProbeResult,
  text: string,
  base: string,
  timeout: number
): Promise<ProbeResult> {
  const variants = [...text.matchAll(/#EXT-X-STREAM-INF:([^\n]*)/g)]
  if (variants.length) {
    const heights = [
      ...new Set([...text.matchAll(/RESOLUTION=(\d+)x(\d+)/g)].map((m) => +m[2]))
    ].sort((a, b) => b - a)
    const bws = [...(',' + text).matchAll(/[^-]BANDWIDTH=(\d+)/g)].map((m) => +m[1])
    const codecs = [...new Set([...text.matchAll(/CODECS="([^"]+)"/g)].map((m) => m[1]))].sort()
    const fps = [...text.matchAll(/FRAME-RATE=([\d.]+)/g)].map((m) => +m[1])
    Object.assign(info, {
      variants: variants.length,
      resolution: heights.map((h) => `${h}p`).join(' / '),
      bitrate: bws.length ? kbps(Math.max(...bws)) : '',
      codecs: codecs.join(', ').slice(0, 80),
      fps: fps.length ? String(Math.max(...fps)) : ''
    })
  }
  try {
    for (let i = 0; i < 3 && text.includes('#EXT-X-STREAM-INF'); i++) {
      const uri = firstUri(text, base)
      if (!uri) break
      const r = await httpGet(uri, { timeout })
      text = r.body.toString('utf8')
      base = r.final
      if (!text.replace(/^[\uFEFF \r\n]+/, '').startsWith('#EXTM3U'))
        return Object.assign(info, { status: 'broken', reason: 'variant playlist is not HLS' })
    }
    if (text.includes('#EXT-X-KEY') && !text.includes('METHOD=NONE'))
      info.codecs = [info.codecs, 'encrypted'].filter(Boolean).join(' · ')
    if (!text.includes('#EXTINF'))
      return Object.assign(info, { status: 'broken', reason: 'playlist has no segments' })
    const seg = firstUri(text, base)
    if (!seg) return Object.assign(info, { status: 'broken', reason: 'playlist has no segments' })
    const r = await httpGet(seg, { timeout, size: 4096 })
    info.segment = `${r.code} ${r.ctype.split(';')[0]}`.trim()
    return Object.assign(info, { status: 'ok', reason: 'plays (segment downloaded)' })
  } catch (e) {
    if (e instanceof HttpError)
      return Object.assign(info, {
        status: 'broken',
        reason: `manifest ok, segment HTTP ${e.code}`,
        segment: String(e.code)
      })
    return Object.assign(info, {
      status: 'broken',
      reason: `manifest ok, segment failed (${(e as Error).message})`
    })
  }
}
