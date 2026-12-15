/** Names for a new playlist, worked out the same way in the app and in the add dialog. */
import { detect } from './detect'

const host = (url: string): string => {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

/** The name a playlist gives itself: "#PLAYLIST:My TV", or name="…" / title="…" on the #EXTM3U line. */
export function ownName(text: string): string {
  const head = text.slice(0, 4000)
  const tag = /^#PLAYLIST:\s*(.+?)\s*$/m.exec(head)?.[1]
  const attr = /^#EXTM3U[^\n]*?\b(?:x-tvg-name|playlist-name|name|title)="([^"]+)"/im.exec(
    head
  )?.[1]
  return (tag || attr || '').slice(0, 80)
}

/** Words that say nothing about a playlist when they are its file name */
const PLAIN = /^(get|playlist|index|iptv|tv|list|play|stream|streams|channels?|live|m3u8?|\d+)$/i

/** "http://tv.example.com/sports-hd.m3u" → "sports hd · tv.example.com"; a plain name → just the host */
export function linkName(url: string): string {
  try {
    const u = new URL(url)
    const file = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '')
      .replace(/\.(m3u8?|php|txt)$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim()
    return file && !PLAIN.test(file) && file.length <= 40 ? `${file} · ${u.hostname}` : u.hostname
  } catch {
    return url
  }
}

/** A file's name without its folder or extension */
export const fileName = (path: string): string =>
  path
    .trim()
    .split(/[\\/]/)
    .pop()!
    .replace(/\.m3u8?$/i, '')

export const xtreamName = (server: string, user: string): string => `${user} @ ${host(server)}`
export const stalkerName = (portal: string, mac: string): string =>
  `${host(portal)} · ${mac.toUpperCase()}`

/** Two letters that stand for a playlist: "Sports Pack" → "SP", "127.0.0.1:8080" → "12". */
export function initials(title: string): string {
  const words = title.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (words.length >= 2 && /^\p{L}/u.test(words[0]) && /^\p{L}/u.test(words[1]))
    return (words[0][0] + words[1][0]).toUpperCase()
  return (words.join('').slice(0, 2) || '?').toUpperCase()
}

/** The name, or "name 2", "name 3"… when another playlist already has it. */
export function uniqueName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map((t) => t.trim().toLowerCase()))
  if (!used.has(name.trim().toLowerCase())) return name
  let n = 2
  while (used.has(`${name} ${n}`.toLowerCase())) n++
  return `${name} ${n}`
}

const SECRET = /pass|pwd|token|key|auth|sig|secret|user|login|mac|session/i

/**
 * Where a playlist comes from, short and without passwords, to tell apart two with the same name:
 * "list.m3u · 127.0.0.1:47123", "My list.m3u", "bob @ host.tld:8080", "Pasted text".
 */
export function sourceHint(source: string): string {
  const s = source.trim()
  if (s.includes('\n')) return 'Pasted text'
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(s)) return s.split(/[\\/]/).pop() || s
  const plain = /#m3u$/i.test(s)
  const d = detect(plain ? s.slice(0, -4) : s)
  try {
    const u = new URL(d.url)
    if (!plain && d.kind === 'xtream' && d.user) return `${d.user} @ ${u.host}`
    if (d.kind === 'stalker' && d.mac) return `${u.host} · ${d.mac.toUpperCase()}`
    const file = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '')
    // the query often tells two links apart; values that could be a login are left out
    const query = [...u.searchParams].map(([k, v]) => `${k}=${SECRET.test(k) ? '…' : v}`).join('&')
    const path = `${file}${query ? `?${query}` : ''}`
    const short = path.length > 48 ? `${path.slice(0, 47)}…` : path
    return short ? `${short} · ${u.host}` : u.host
  } catch {
    return s.slice(0, 60)
  }
}
