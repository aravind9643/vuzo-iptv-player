import type { AccountInfo, CatKind, Categories, SummaryRow } from '../../shared/types'
import { categoryCounts } from './categories'
import { shortDate } from './dates'
import { HttpError, httpGet } from './http'

/** Accept a server address or a full get.php / player_api.php link; return base URL, user and password. */
export function xtreamParts(
  server: string,
  user = '',
  pw = ''
): { base: string; user: string; pw: string } {
  let u: URL
  try {
    u = new URL(server.trim().includes('://') ? server.trim() : `http://${server.trim()}`)
  } catch {
    return { base: server.trim().replace(/\/$/, ''), user, pw }
  }
  return {
    base: `${u.protocol}//${u.host}`,
    user: user || u.searchParams.get('username') || '',
    pw: pw || u.searchParams.get('password') || ''
  }
}

export async function xtreamApi(
  base: string,
  user: string,
  pw: string,
  action = '',
  timeout = 20,
  progress?: (got: number, total: number) => void
): Promise<{ data: unknown; ms: number }> {
  let url = `${base}/player_api.php?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pw)}`
  if (action) url += `&action=${action}`
  const r = await httpGet(url, { timeout, size: 200_000_000, ranged: false, progress })
  return { data: JSON.parse(r.body.toString('utf8') || 'null'), ms: r.ms }
}

const fmtN = (n: number): string => n.toLocaleString('en-US')
type Obj = Record<string, unknown>

export async function xtreamInfo(server: string, user0 = '', pw0 = ''): Promise<AccountInfo> {
  const { base, user, pw } = xtreamParts(server, user0, pw0)
  if (!user || !pw) return { error: 'Username and password are needed.' }
  let data: unknown
  try {
    data = (await xtreamApi(base, user, pw)).data
  } catch (e) {
    if (e instanceof HttpError)
      return {
        error:
          `Server answered HTTP ${e.code}` +
          ([401, 403].includes(e.code) ? ' - wrong username/password or blocked' : '')
      }
    if (e instanceof SyntaxError)
      return { error: 'The server did not return Xtream data (is this an Xtream Codes server?)' }
    return { error: `Cannot reach the server: ${(e as Error).message}` }
  }
  const d = data as Obj | null
  if (!d || typeof d !== 'object' || !d.user_info)
    return { error: 'Login failed - the server returned no account (wrong username/password?)' }
  const u = d.user_info as Obj
  const s = (d.server_info ?? {}) as Obj
  if (String(u.auth ?? 1) === '0') return { error: 'Login failed - wrong username or password' }
  const exp = u.exp_date
  const days =
    exp && Number.isFinite(+exp!) && +exp! > 0
      ? Math.floor((+exp! - Date.now() / 1000) / 86400)
      : null

  const counts: Record<string, string> = {}
  const categories: Categories = {}
  const jobs: [CatKind, string, string][] = [
    ['Live', 'get_live_streams', 'get_live_categories'],
    ['VOD', 'get_vod_streams', 'get_vod_categories'],
    ['Series', 'get_series', 'get_series_categories']
  ]
  await Promise.all(
    jobs.map(async ([label, action, catAction]) => {
      let items: Obj[] = []
      try {
        const r = (await xtreamApi(base, user, pw, action, 90)).data
        items = Array.isArray(r) ? (r as Obj[]) : []
        counts[label] = fmtN(items.length)
      } catch (e) {
        counts[label] = `error (${(e as Error).name})`
      }
      const names = new Map<string, string>()
      try {
        const cats = (await xtreamApi(base, user, pw, catAction)).data
        for (const c of Array.isArray(cats) ? (cats as Obj[]) : [])
          names.set(String(c.category_id), String(c.category_name ?? ''))
      } catch {
        /* no categories */
      }
      categories[label] = categoryCounts(
        names,
        items.map((i) => String(i.category_id))
      )
    })
  )
  const active = String(u.status ?? '').toLowerCase() === 'active' && (days === null || days >= 0)
  const host = new URL(base).hostname
  const summary: SummaryRow[] = [
    ['🌐', 'Host', host],
    ['🔌', 'Port', String(s.port || new URL(base).port || 80)],
    ['⏲️', 'Timezone', String(s.timezone ?? '')],
    ['📡', 'Live Channels', counts.Live],
    ['🎬', 'VOD', counts.VOD],
    ['📺', 'Series', counts.Series],
    [
      '🤝',
      'Status',
      (active ? '✅ ' : '❌ ') +
        (String(u.status || '') || 'Unknown') +
        (days !== null && days < 0 ? ' (expired)' : '')
    ],
    ['👶🏻', 'Created', shortDate(u.created_at)],
    ['👴🏻', 'Expiry', shortDate(exp) + (days !== null && days >= 0 ? ` (${days} days left)` : '')],
    ['👨‍👩‍👧‍👦', 'Max Connections', String(u.max_connections ?? '')],
    ['👨', 'Active Connections', String(u.active_cons ?? '')]
  ]
  if (String(u.is_trial) === '1') summary.splice(7, 0, ['🧪', 'Trial', 'Yes'])
  return { summary, categories, days_left: days }
}
