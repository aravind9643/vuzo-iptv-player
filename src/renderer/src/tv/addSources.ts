import { ClipboardPaste, FolderOpen, Globe, Radio, Server, type LucideIcon } from 'lucide-react'
import { detect } from '../../../shared/detect'
import type { AccountInfo } from '../../../shared/types'
import type { Saved } from '../lib/player'

/** The ways to add a playlist, shared by the welcome page and the add dialog. */
export type AddStep = 'link' | 'xtream' | 'stalker' | 'file' | 'text'
export const ADD_TYPES: { step: AddStep; label: string; sub: string; icon: LucideIcon }[] = [
  {
    step: 'link',
    label: 'Playlist link',
    sub: 'An M3U link. Xtream and Stalker links work too',
    icon: Globe
  },
  {
    step: 'xtream',
    label: 'Xtream Codes login',
    sub: 'Server, username and password',
    icon: Server
  },
  { step: 'stalker', label: 'Stalker portal', sub: 'Portal address and MAC address', icon: Radio },
  { step: 'file', label: 'File on this PC', sub: 'A .m3u or .m3u8 file', icon: FolderOpen },
  { step: 'text', label: 'Playlist text', sub: 'Paste the playlist itself', icon: ClipboardPaste }
]

/** The step the dialog opens on for a preset kind and mode */
export function stepOf(kind?: Saved['kind'], mode?: 'url' | 'file' | 'text'): AddStep {
  if (kind === 'xtream' || kind === 'stalker') return kind
  return mode === 'file' ? 'file' : mode === 'text' ? 'text' : 'link'
}

/** "host:8080/list.m3u" → "http://host:8080/list.m3u"; anything else unchanged */
export function withScheme(s: string): string {
  const v = s.trim()
  if (!v || /^[a-z][\w+.-]*:\/\//i.test(v)) return v
  const host = v.split(/[/?#\s]/)[0]
  return /^[\w-]+(\.[\w-]+)+(:\d+)?$|^[\w.-]+:\d+$|^localhost(:\d+)?$/i.test(host)
    ? `http://${v}`
    : v
}
export const isUrl = (s: string): boolean => /^https?:\/\/[^\s/]+/i.test(s.trim())
export const origin = (u: string): string => {
  try {
    return new URL(u).origin
  } catch {
    return u
  }
}
export const hostOf = (u: string): string => {
  try {
    return new URL(u).host
  } catch {
    return u
  }
}

export const MAC = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/
/** Typed or pasted in any form ("001a79-12…"): shown as 00:1A:79:12:34:56 */
export function formatMac(v: string): string {
  const hex = v
    .replace(/[^0-9a-f]/gi, '')
    .slice(0, 12)
    .toUpperCase()
  return hex.match(/.{1,2}/g)?.join(':') ?? ''
}

export const isFilePath = (s: string): boolean =>
  !/^https?:/i.test(s.trim()) && !s.includes('\n') && /\.m3u8?$/i.test(s.trim())

/** "#m3u" on a link: load it as a plain playlist even when it looks like an Xtream login */
export const PLAIN = '#m3u'
export const isPlain = (s: string): boolean => /^https?:\/\/\S+#m3u$/i.test(s.trim())

export const xtreamSource = (server: string, user: string, pass: string): string =>
  `${server.trim().replace(/\/+$/, '')}/get.php?username=${encodeURIComponent(user.trim())}&password=${encodeURIComponent(pass.trim())}&type=m3u_plus`

/** One key for sources that load the same playlist, to spot one that is already saved */
export function sourceKey(source: string): string {
  const s = source.trim()
  if (!s || s.includes('\n')) return ''
  if (isFilePath(s)) return `f|${s.toLowerCase().replace(/\\/g, '/')}`
  const plain = isPlain(s)
  const d = detect(plain ? s.slice(0, -PLAIN.length) : s)
  if (!plain && d.kind === 'xtream' && d.user) return `x|${origin(d.url).toLowerCase()}|${d.user}`
  if (d.kind === 'stalker' && d.mac) return `s|${origin(d.url).toLowerCase()}|${d.mac}`
  try {
    const u = new URL(d.url)
    return `u|${u.protocol}//${u.host.toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`
  } catch {
    return `u|${s}`
  }
}

/** What a quick test of a login found: "Working · expires 3 Mar 2027 · 1 of 2 connections in use" */
export function accountLine(info: AccountInfo): { ok: boolean; text: string } {
  if (info.error) return { ok: false, text: info.error }
  const get = (k: string): string => {
    const v = info.summary?.find((r) => r[1] === k)?.[2]
    return v == null || /^(unknown|n\/a|-|null|)$/i.test(String(v).trim()) ? '' : String(v)
  }
  const ok = get('Status').includes('✅')
  const expiry = get('Expiry')
    .replace(/\s*\(.*\)/, '')
    .replace(/,?\s*\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?$/i, '')
  const max = get('Max Connections')
  const act = get('Active Connections')
  const days = info.days_left
  return {
    ok,
    text: [
      ok ? 'Working' : get('Status').replace(/(?:✅|❌|⚠️)\s*/gu, '') || 'Not working',
      expiry && `expires ${expiry}${days != null && days >= 0 ? ` (${days} days)` : ''}`,
      max && (act ? `${act} of ${max} connections in use` : `${max} connections`)
    ]
      .filter(Boolean)
      .join(' · ')
  }
}

/** "12.4 MB" */
export function sizeText(n: number): string {
  return n < 1024
    ? `${n} B`
    : n < 1024 * 1024
      ? `${Math.round(n / 1024)} KB`
      : `${(n / 1024 / 1024).toFixed(1)} MB`
}

/** "54 channels in 6 groups" for pasted playlist text */
export function textStats(text: string): { entries: number; groups: number } {
  const entries = (text.match(/^#EXTINF/gm) ?? []).length
  const groups = new Set([...text.matchAll(/group-title="([^"]*)"/g)].map((m) => m[1])).size
  return { entries, groups }
}
