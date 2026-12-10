import type { Detected } from '../../shared/types'

export const MAC_RE = /\b([0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5})\b/
const MAC_ALL = /\b([0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5})\b/g
const XT_PATH = /^\/(?:live\/)?([^/]+)\/([^/]+)\/\d+(?:\.\w+)?$/

const parse = (url: string): URL | null => {
  try {
    return new URL(url)
  } catch {
    return null
  }
}

/** Work out what a pasted line is: an M3U playlist, an Xtream account or a Stalker portal (+ MAC). */
export function detect(raw: string): Detected {
  const line = raw.trim()
  const mac = line.match(MAC_RE)
  const url = line.match(/https?:\/\/\S+/)?.[0] ?? line
  const u = parse(url)
  const user = u?.searchParams.get('username')
  const pass = u?.searchParams.get('password')
  if (user && pass) return { kind: 'xtream', url, user, pass, line }
  if (mac || (u && /\/c\/?$|portal\.php|stalker_portal|server\/load\.php/.test(u.pathname)))
    return { kind: 'stalker', url, mac: mac ? mac[1].toUpperCase() : '', line }
  const m = u ? u.pathname.match(XT_PATH) : null // a single Xtream channel link: /live/user/pass/123.ts
  if (m && u?.host)
    return {
      kind: 'xtream',
      url: `${u.protocol}//${u.host}`,
      user: decodeURIComponent(m[1]),
      pass: decodeURIComponent(m[2]),
      line
    }
  return { kind: 'm3u', url, line }
}

/** One entry per thing to check. MAC addresses on their own lines belong to the portal URL above them. */
export function expandLines(text: string): string[] {
  const out: string[] = []
  let portal: string | null = null
  let waiting = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const url = line.match(/https?:\/\/\S+/)?.[0]
    const macs = [...line.matchAll(MAC_ALL)].map((m) => m[1])
    if (url) {
      if (waiting && portal) out.push(portal)
      if (macs.length || detect(line).kind !== 'stalker') {
        if (macs.length) out.push(...macs.map((m) => `${url} ${m}`))
        else out.push(line)
        portal = macs.length ? url : null
        waiting = false
      } else {
        portal = url
        waiting = true
      }
    } else if (macs.length && portal) {
      out.push(...macs.map((m) => `${portal} ${m}`))
      waiting = false
    }
  }
  if (waiting && portal) out.push(portal)
  return out
}

/** Replace secrets (plain and URL-encoded) with *** */
export function mask(text: string, ...secrets: (string | undefined)[]): string {
  for (const s of secrets)
    if (s) text = text.split(s).join('***').split(encodeURIComponent(s)).join('***')
  return text
}
