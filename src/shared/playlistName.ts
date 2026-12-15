/** Names for a new playlist, worked out the same way in the app and in the add dialog. */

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
