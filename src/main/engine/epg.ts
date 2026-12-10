import type { PEpg } from '../../shared/types'
import fs from 'node:fs/promises'
import zlib from 'node:zlib'
import { httpGet } from './http'

/** An XMLTV guide held in memory: programmes per channel id, sorted by start. */
interface Guide {
  at: number
  byId: Map<string, PEpg[]>
  /** normalised display name → channel id, for channels without a tvg-id */
  byName: Map<string, string>
}
const guides = new Map<string, Promise<Guide>>()
const KEEP_BEFORE = 7 * 864e5 // a week back, for catch-up
const KEEP_AFTER = 3 * 864e5

export const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/\b(hd|fhd|uhd|4k|sd|hevc|h265|\+1)\b|\[.*?\]|\(.*?\)/g, '')
    .replace(/^[a-z]{2,3}\s*[|:-]\s*/, '') // "US: ", "UK | "
    .replace(/[^\p{L}\p{N}]+/gu, '')

const unxml = (s: string): string =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&amp;/g, '&')
    .trim()

/** "20261210183000 +0100" → epoch ms */
export function xmltvTime(t: string): number {
  const m = t.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-]\d{4})?/)
  if (!m) return NaN
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0))
  if (!m[7]) return utc
  const sign = m[7][0] === '-' ? -1 : 1
  return utc - sign * (+m[7].slice(1, 3) * 60 + +m[7].slice(3, 5)) * 60_000
}

export function parseXmltv(xml: string, now = Date.now()): Guide {
  const byId = new Map<string, PEpg[]>()
  const byName = new Map<string, string>()
  for (const m of xml.matchAll(/<channel\s[^>]*id="([^"]*)"[^>]*>([\s\S]*?)<\/channel>/g)) {
    for (const d of m[2].matchAll(/<display-name[^>]*>([\s\S]*?)<\/display-name>/g)) {
      const n = norm(unxml(d[1]))
      if (n && !byName.has(n)) byName.set(n, unxml(m[1]))
    }
  }
  const attr = (tag: string, k: string): string =>
    tag.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1] ?? ''
  for (const m of xml.matchAll(/<programme\s([^>]*)>([\s\S]*?)<\/programme>/g)) {
    const start = xmltvTime(attr(m[1], 'start'))
    const end = xmltvTime(attr(m[1], 'stop'))
    if (!(end > now - KEEP_BEFORE && start < now + KEEP_AFTER)) continue
    const id = unxml(attr(m[1], 'channel'))
    const title = unxml(m[2].match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? '')
    const desc = unxml(m[2].match(/<desc[^>]*>([\s\S]*?)<\/desc>/)?.[1] ?? '') || undefined
    let l = byId.get(id)
    if (!l) byId.set(id, (l = []))
    l.push({ title, desc, start, end })
  }
  for (const l of byId.values()) l.sort((a, b) => a.start - b.start)
  return { at: now, byId, byName }
}

/** Download (once per 6 hours) and parse a guide. */
export function loadGuide(url: string, fresh = false): Promise<Guide> {
  const g = guides.get(url)
  if (g && !fresh) return g
  // a web address, or a guide file on this PC (.xml or .xml.gz)
  const read = /^https?:\/\//i.test(url)
    ? httpGet(url, { timeout: 180, size: 400_000_000, ranged: false }).then((r) => r.body)
    : fs
        .readFile(url.replace(/^file:\/\//, ''))
        .then((b) => (b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b))
  const p = read.then((b) => parseXmltv(b.toString('utf8')))
  guides.set(url, p)
  p.catch(() => guides.delete(url))
  setTimeout(() => guides.get(url) === p && guides.delete(url), 6 * 3600_000)
  return p
}

export interface GuideQuery {
  url: string
  /** [epg id, channel name] per channel */
  channels: [string, string][]
  from: number
  to: number
}

/** Programmes overlapping [from, to] for each requested channel (same order). */
export async function guideFor(
  q: GuideQuery
): Promise<{ error?: string; rows: PEpg[][]; total: number }> {
  try {
    const g = await loadGuide(q.url)
    const rows = q.channels.map(([id, name]) => {
      const key = (id && g.byId.has(id) ? id : '') || g.byName.get(norm(name)) || ''
      return (g.byId.get(key) ?? []).filter((p) => p.end > q.from && p.start < q.to)
    })
    return { rows, total: g.byId.size }
  } catch (e) {
    return {
      error: `Could not load the programme guide: ${(e as Error).message}`,
      rows: [],
      total: 0
    }
  }
}
