import { existsSync, readFileSync } from 'node:fs'
import type { Entry } from '../../shared/types'
import { httpGet } from './http'

const ATTR = /([\w-]+)="([^"]*)"/g
const attrs = (line: string): Record<string, string> =>
  Object.fromEntries([...line.matchAll(ATTR)].map((m) => [m[1], m[2]]))

/** Parse M3U text into its header attributes and entries. */
export function parseM3U(text: string): { header: Record<string, string>; entries: Entry[] } {
  let header: Record<string, string> = {}
  const entries: Entry[] = []
  let cur: Omit<Entry, 'url'> | null = null
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('#EXTM3U')) header = attrs(line)
    else if (line.startsWith('#EXTINF')) {
      const a = attrs(line)
      const comma = line.lastIndexOf(',')
      const name = comma >= 0 ? line.slice(comma + 1).trim() : ''
      cur = {
        name: name || a['tvg-name'] || '',
        group: a['group-title'] || '',
        logo: a['tvg-logo'] || '',
        tvg_id: a['tvg-id'] || '',
        extinf: line
      }
    } else if (line && !line.startsWith('#')) {
      entries.push({
        ...(cur ?? {
          name: line.split('/').pop()!.slice(0, 60),
          group: '',
          logo: '',
          tvg_id: '',
          extinf: ''
        }),
        url: line
      })
      cur = null
    }
  }
  return { header, entries }
}

/** A playlist URL is downloaded; anything else is taken as the playlist text itself. */
export async function loadText(
  source: string,
  progress?: (got: number, total: number) => void
): Promise<string> {
  const s = source.trim()
  if (/^https?:\/\//i.test(s)) {
    const r = await httpGet(s, { timeout: 30, size: 50_000_000, ranged: false, progress })
    return r.body.toString('utf8')
  }
  // a playlist file on this PC
  if (!s.includes('\n') && /\.m3u8?$/i.test(s) && existsSync(s)) return readFileSync(s, 'utf8')
  return source
}

export const VOD = /\/(movie|series)\/|\.(mkv|mp4|avi)(\?|$)/i
