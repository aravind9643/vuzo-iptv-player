const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december'
]

/** Parse the expiry formats portals use: 2027-04-08 [12:00[:00]], "April 8, 2027, 3:33 am", 08.04.2027, unix time. */
export function parseDate(text: unknown): Date | null {
  const t = String(text ?? '').trim()
  if (!t || t.startsWith('0000')) return null
  if (/^\d{9,}$/.test(t)) return new Date(+t * 1000)
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/)
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))
  m = t.replace(/,/g, '').match(/^([A-Za-z]+) (\d{1,2}) (\d{4})(?: (\d{1,2}):(\d{2})\s*(am|pm)?)?/i)
  if (m) {
    const mon = MONTHS.indexOf(m[1].toLowerCase())
    if (mon < 0) return null
    let h = +(m[4] ?? 0)
    if (m[6]) h = (h % 12) + (m[6].toLowerCase() === 'pm' ? 12 : 0)
    return new Date(+m[3], mon, +m[2], h, +(m[5] ?? 0))
  }
  m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/)
  if (m) return new Date(+m[3], +m[2] - 1, +m[1])
  return null
}

/** Whole days until the date (negative when past), or null when unknown. */
export function daysLeft(text: unknown, now = Date.now()): number | null {
  const d = parseDate(text)
  return d ? Math.floor((d.getTime() - now) / 86_400_000) : null
}

/** 4/8/2027 style short date from a unix timestamp; "Unlimited" when empty. */
export function shortDate(ts: unknown): string {
  const n = Number(ts)
  if (ts === null || ts === undefined || ts === '' || ts === 'null' || n === 0) return 'Unlimited'
  if (!Number.isFinite(n)) return String(ts)
  const d = new Date(n * 1000)
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`
}
