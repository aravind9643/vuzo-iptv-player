import { randomBytes } from 'node:crypto'
import type {
  CatKind,
  Entry,
  PlaylistRequest,
  PlaylistResult,
  ProbeResult
} from '../../shared/types'
import { APP_NAME } from '../../shared/brand'
import { detect } from './detect'
import { session } from './stalker'
import { xtreamApi, xtreamParts } from './xtream'

type Obj = Record<string, unknown>
/** id -> m3u text, served by the local server while the app runs */
export const PLAYLISTS = new Map<string, string>()

const attr = (v: unknown): string =>
  String(v ?? '')
    .replace(/"/g, "'")
    .replace(/\n/g, ' ')
    .trim()
export const extinf = (
  name: unknown,
  group: unknown,
  logo: unknown = '',
  tvgId: unknown = ''
): string =>
  `#EXTINF:-1 tvg-id="${attr(tvgId)}" tvg-name="${attr(name)}" tvg-logo="${attr(logo)}" group-title="${attr(group)}",${String(name ?? '').trim()}`

export async function xtreamPlaylist(
  server: string,
  user0: string,
  pw0: string,
  kinds: CatKind[],
  wanted: PlaylistRequest['categories'],
  fmt: 'ts' | 'm3u8'
): Promise<{ text: string; count: number }> {
  const { base, user, pw } = xtreamParts(server, user0, pw0)
  const q = `username=${encodeURIComponent(user)}&password=${encodeURIComponent(pw)}`
  const lines = [`#EXTM3U url-tvg="${base}/xmltv.php?${q}" x-tvg-url="${base}/xmltv.php?${q}"`]
  let count = 0
  const parts: [CatKind, string, string, string][] = [
    ['Live', 'get_live_categories', 'get_live_streams', 'live'],
    ['VOD', 'get_vod_categories', 'get_vod_streams', 'movie']
  ]
  for (const [kind, catAction, action, path] of parts) {
    if (!kinds.includes(kind)) continue
    const keepList = wanted[kind]
    const keep = keepList ? new Set(keepList) : null
    const cats = (await xtreamApi(base, user, pw, catAction)).data
    const names = new Map(
      (Array.isArray(cats) ? (cats as Obj[]) : []).map((c) => [
        String(c.category_id),
        String(c.category_name ?? '')
      ])
    )
    const items = (await xtreamApi(base, user, pw, action, 120)).data
    for (const it of Array.isArray(items) ? (items as Obj[]) : []) {
      const group = names.get(String(it.category_id)) ?? ''
      if (keep && !keep.has(group)) continue
      const ext = kind === 'Live' ? fmt : String(it.container_extension || 'mp4')
      lines.push(
        extinf(it.name, group, it.stream_icon, kind === 'Live' ? it.epg_channel_id : ''),
        `${base}/${path}/${encodeURIComponent(user)}/${encodeURIComponent(pw)}/${it.stream_id}.${ext}`
      )
      count++
    }
  }
  return { text: lines.join('\n') + '\n', count }
}

export async function stalkerPlaylist(
  portal: string,
  mac: string,
  wanted: PlaylistRequest['categories'],
  mode: 'proxy' | 'direct',
  host: string
): Promise<{ text: string; count: number; viaPc: number }> {
  const st = await session(portal, mac, true)
  const keepList = wanted.Live
  const keep = keepList ? new Set(keepList) : null
  const lines = ['#EXTM3U']
  let count = 0
  let viaPc = 0
  for (const c of await st.channels()) {
    if (keep && !keep.has(c.group)) continue
    const direct = c.cmd.trim().replace(/^\S*ffmpeg\s+|^auto\s+/, '')
    let hostname: string | null = null
    try {
      hostname = new URL(direct).hostname
    } catch {
      /* no URL */
    }
    const needsToken =
      !direct.startsWith('http') ||
      !hostname ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1'
    let url: string
    if (mode === 'direct' && !needsToken) url = direct
    else {
      if (mode === 'direct') viaPc++
      url =
        `${host}/stalker/play?` +
        new URLSearchParams({ portal, mac: mac.toUpperCase(), cmd: c.cmd }).toString()
    }
    lines.push(extinf(c.name, c.group, c.logo, c.tvg_id), url)
    count++
  }
  return { text: lines.join('\n') + '\n', count, viaPc }
}

export async function buildPlaylist(req: PlaylistRequest, host: string): Promise<PlaylistResult> {
  const d = detect(req.line)
  let text: string
  let count: number
  let name: string
  let note = ''
  try {
    if (d.kind === 'xtream') {
      ;({ text, count } = await xtreamPlaylist(
        d.url,
        d.user!,
        d.pass!,
        req.kinds,
        req.categories,
        req.fmt
      ))
      name = `${d.user}@${new URL(d.url).hostname}`
    } else if (d.kind === 'stalker' && d.mac) {
      const r = await stalkerPlaylist(d.url, d.mac, req.categories, req.mode, host)
      ;({ text, count } = r)
      name = `${d.mac.replace(/:/g, '')}@${new URL(d.url).hostname}`
      if (r.viaPc)
        note = `${r.viaPc.toLocaleString('en-US')} channels have no direct link on this portal, so they go through this PC anyway.`
    } else
      return {
        error: 'Playlists can be built for Xtream accounts and Stalker portals (with a MAC).'
      }
  } catch (e) {
    return { error: `Could not build the playlist: ${(e as Error).message}` }
  }
  const id = randomBytes(4).toString('hex')
  PLAYLISTS.set(id, text)
  return {
    id,
    count,
    text: text.length < 3_000_000 ? text : '',
    size: text.length,
    url: `${host}/playlist/${id}.m3u`,
    filename: `${name.replace(/[^\w.@-]+/g, '_')}.m3u`,
    note
  }
}

/** Export a stream check: working (or working + blocked, or all) as M3U, or everything as CSV. */
export function exportStreams(
  entries: Entry[],
  results: (ProbeResult | null)[],
  header: Record<string, string>,
  fmt: 'm3u' | 'csv',
  which: 'ok' | 'playable' | 'all'
): string {
  const keep =
    which === 'ok' ? new Set(['ok']) : which === 'playable' ? new Set(['ok', 'blocked']) : null
  const idx = results.flatMap((r, i) => (r && (!keep || keep.has(r.status)) ? [i] : []))
  if (fmt === 'csv') {
    const cols = [
      'status',
      'reason',
      'ms',
      'code',
      'type',
      'resolution',
      'bitrate',
      'codecs',
      'fps',
      'variants',
      'server'
    ] as const
    const q = (v: unknown): string => {
      const s = String(v ?? '')
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const rows = [['name', 'group', ...cols, 'url'].join(',')]
    for (const i of idx)
      rows.push(
        [entries[i].name, entries[i].group, ...cols.map((c) => results[i]![c]), entries[i].url]
          .map(q)
          .join(',')
      )
    return rows.join('\n') + '\n'
  }
  const head =
    '#EXTM3U' +
    Object.entries(header)
      .map(([k, v]) => ` ${k}="${v}"`)
      .join('')
  const lines = [
    head,
    `# Checked ${new Date().toISOString().slice(0, 16).replace('T', ' ')} with ${APP_NAME} · ${idx.length} streams (${which})`
  ]
  for (const i of idx) {
    const e = entries[i]
    lines.push(e.extinf || extinf(e.name, e.group, e.logo, e.tvg_id), e.url)
  }
  return lines.join('\n') + '\n'
}
