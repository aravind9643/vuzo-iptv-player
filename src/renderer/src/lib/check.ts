import type { getState } from './store'

const pad = (n: number): string => String(n).padStart(2, '0')

/** "2026-12-15 11:28:04" → Date (local time) */
export const parseTime = (t: string): Date => new Date(t.replace(' ', 'T'))

/** "Today at 11:28", "Yesterday at 09:02", "Mon at 18:40", "3 Nov at 10:00", "3 Nov 2025" */
export function whenText(t: string | number | Date): string {
  const d = typeof t === 'string' ? parseTime(t) : new Date(t)
  if (isNaN(d.getTime())) return String(t)
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const midnight = new Date().setHours(0, 0, 0, 0)
  const days = Math.ceil((midnight - d.getTime()) / 864e5)
  if (days <= 0) return `Today at ${hm}`
  if (days === 1) return `Yesterday at ${hm}`
  if (days < 7) return `${d.toLocaleDateString(undefined, { weekday: 'short' })} at ${hm}`
  if (d.getFullYear() === new Date().getFullYear())
    return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} at ${hm}`
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Just the time of day: "11:28" */
export const timeOf = (t: string): string => t.slice(11, 16)

/**
 * A link made readable: the host, then the file or account it points at.
 * "http://127.0.0.1:47123/live/list.m3u" → { host: "127.0.0.1", rest: "list.m3u" }
 * Anything that is not a link comes back whole in `host`.
 */
export function prettyLink(s: string): { host: string; rest: string } {
  const text = s.trim()
  const m = /^(https?:\/\/\S+?)(?:\s+(\S.*))?$/i.exec(text)
  if (!m) return { host: text, rest: '' }
  try {
    const u = new URL(m[1])
    const user = u.searchParams.get('username')
    const file = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '')
    const rest = m[2]
      ? m[2].toUpperCase() // a portal and its MAC address
      : user
        ? `user ${user}`
        : file
    return { host: u.hostname, rest }
  } catch {
    return { host: text, rest: '' }
  }
}

/** One line hiding passwords, for tooltips. */
export const safeLink = (s: string): string => s.replace(/((?:password|pass)=)[^&\s]+/gi, '$1•••')

type Opts = ReturnType<typeof getState>['opts']

/** "20 at a time · 10 s timeout · live only" */
export function optsSummary(o: Opts): string {
  return [
    `${o.workers} at a time`,
    `${o.timeout} s timeout`,
    o.limit ? `first ${o.limit.toLocaleString()}` : '',
    o.liveOnly ? 'live only' : 'films and series too'
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "39 working · 16 failed" */
export function okBadText(ok: number, bad: number): string {
  return [
    ok || !bad ? `${ok.toLocaleString()} working` : '',
    bad ? `${bad.toLocaleString()} failed` : ''
  ]
    .filter(Boolean)
    .join(' · ')
}

/** How a run changed since the one before: "no change", "+3 working", "2 fewer working" */
export function changeText(ok: number, total: number, prevOk: number, prevTotal: number): string {
  if (ok === prevOk && total === prevTotal) return 'no change'
  const d = ok - prevOk
  if (d > 0) return `${d.toLocaleString()} more working`
  if (d < 0) return `${(-d).toLocaleString()} fewer working`
  return `${total.toLocaleString()} checked, was ${prevTotal.toLocaleString()}`
}
