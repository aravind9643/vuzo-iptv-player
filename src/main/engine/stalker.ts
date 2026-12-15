import type { AccountInfo, Categories, Category, Entry, SummaryRow } from '../../shared/types'
import { categoryCounts } from './categories'
import { daysLeft } from './dates'
import { HttpError, httpGet, pool, sleep } from './http'

const STB_UA =
  'Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3'
type Obj = Record<string, unknown>

export interface StalkerChannel extends Entry {
  cmd: string
}

/** Minimal Stalker / Ministra client: handshake with the MAC address, then JSON calls with the token. */
export class Stalker {
  root: string
  api = ''
  token = ''
  profile: Obj = {}

  private constructor(
    public mac: string,
    portal: string,
    private timeout = 20
  ) {
    const p = portal.trim().replace(/\/+$/, '').replace(/\/c$/, '')
    this.root = p.replace(/\/(stalker_portal\/server\/load|server\/load|portal)\.php.*$/, '')
  }

  static async login(portal: string, mac: string, timeout = 20): Promise<Stalker> {
    const m = mac.trim().toUpperCase()
    if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(m))
      throw new Error('MAC address must look like 00:1A:79:12:34:56')
    const st = new Stalker(m, portal, timeout)
    let answered = false
    for (const path of ['/portal.php', '/server/load.php', '/stalker_portal/server/load.php']) {
      try {
        const js = (await st.call(
          { type: 'stb', action: 'handshake', token: '', prehash: '0' },
          st.root + path
        )) as Obj | null
        answered ||= js !== null && js !== undefined
        if (js && typeof js === 'object' && js.token) {
          st.api = st.root + path
          st.token = String(js.token)
          break
        }
      } catch {
        /* try the next path */
      }
    }
    if (!st.api)
      throw new Error(
        answered
          ? 'The portal refused this MAC address (not registered, expired or blocked)'
          : 'No Stalker portal answered at that address (tried portal.php and load.php)'
      )
    st.profile =
      ((await st.call({
        type: 'stb',
        action: 'get_profile',
        hd: '1',
        num_banks: '2',
        stb_type: 'MAG250',
        sn: '',
        ver: 'ImageDescription: 0.2.18-r23-250'
      })) as Obj) || {}
    return st
  }

  /** One portal call. Portals rate-limit bursts, so HTTP 429 waits and retries. */
  async call(params: Record<string, string>, api?: string): Promise<unknown> {
    const qs = new URLSearchParams({ ...params, JsHttpRequest: '1-xml' }).toString()
    const url = `${api || this.api}?${qs}`
    const headers: Record<string, string> = {
      'user-agent': STB_UA,
      'x-user-agent': 'Model: MAG250; Link: WiFi',
      referer: this.root + '/c/',
      cookie: `mac=${encodeURIComponent(this.mac)}; stb_lang=en; timezone=UTC`
    }
    if (this.token) headers.authorization = 'Bearer ' + this.token
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await httpGet(url, {
          timeout: this.timeout,
          size: 100_000_000,
          ranged: false,
          headers
        })
        const data = JSON.parse(r.body.toString('utf8') || 'null') as Obj | null
        return data && typeof data === 'object' ? data.js : null
      } catch (e) {
        if (!(e instanceof HttpError) || e.code !== 429 || attempt === 3) throw e
        await sleep(1500 * (attempt + 1))
      }
    }
  }

  async genres(): Promise<Map<string, string>> {
    const g = (await this.call({ type: 'itv', action: 'get_genres' })) as Obj[] | null
    return new Map((Array.isArray(g) ? g : []).map((x) => [String(x.id), String(x.title ?? '')]))
  }

  async allChannels(): Promise<Obj[]> {
    const js = (await this.call({ type: 'itv', action: 'get_all_channels' })) as Obj | Obj[] | null
    const data = Array.isArray(js) ? js : ((js as Obj | null)?.data as Obj[] | undefined)
    return Array.isArray(data) ? data : []
  }

  async channels(): Promise<StalkerChannel[]> {
    const [genres, data] = await Promise.all([this.genres(), this.allChannels()])
    return data.map((c) => ({
      name: String(c.name ?? ''),
      group: genres.get(String(c.tv_genre_id)) ?? '',
      logo: String(c.logo ?? ''),
      tvg_id: String(c.xmltv_id ?? ''),
      url: String(c.cmd ?? ''),
      cmd: String(c.cmd ?? ''),
      extinf: ''
    }))
  }

  /** A playable link for a channel right now (portal tokens expire). */
  async link(cmd: string): Promise<string> {
    const js = (await this.call({
      type: 'itv',
      action: 'create_link',
      cmd,
      series: '',
      forced_storage: '0',
      disable_ad: '0',
      download: '0'
    })) as Obj | null
    const out = String((js && js.cmd) || cmd)
      .trim()
      .replace(/^\S*ffmpeg\s+|^auto\s+/, '')
    if (!out.startsWith('http')) throw new Error('no http link')
    return out
  }
}

export async function stalkerInfo(portal: string, mac: string): Promise<AccountInfo> {
  let st: Stalker
  try {
    st = await Stalker.login(portal, mac)
  } catch (e) {
    return { error: (e as Error).message }
  }
  const p = st.profile
  let main: Obj = {}
  try {
    main = ((await st.call({ type: 'account_info', action: 'get_main_info' })) as Obj) || {}
  } catch {
    /* optional */
  }
  const categories: Categories = {}
  let live = 0
  let liveCount: string
  try {
    const [data, genres] = await Promise.all([
      st.allChannels(),
      st.genres().catch(() => new Map<string, string>())
    ])
    genres.delete('*')
    live = data.length
    liveCount = live.toLocaleString('en-US')
    categories.Live = categoryCounts(
      genres,
      data.map((c) => String(c.tv_genre_id))
    )
  } catch (e) {
    liveCount = `error (${(e as Error).name})`
  }
  const counts: Record<string, string> = {}
  await Promise.all(
    (['VOD', 'Series'] as const).map(async (label) => {
      const t = label === 'VOD' ? 'vod' : 'series'
      try {
        const js = (await st.call({ type: t, action: 'get_ordered_list', p: '1' })) as Obj | null
        const total = js?.total_items
        counts[label] =
          total !== undefined && total !== null && total !== ''
            ? Number(total).toLocaleString('en-US')
            : 'n/a'
      } catch (e) {
        counts[label] = `error (${(e as Error).name})`
      }
      try {
        const cats = (await st.call({ type: t, action: 'get_categories' })) as Obj[] | null
        categories[label] = (Array.isArray(cats) ? cats : [])
          .filter((c) => String(c.id) !== '*' && c.title)
          .map((c): Category => [String(c.title), null])
      } catch {
        /* optional */
      }
    })
  )
  const exp = String(main.phone || main.end_date || p.expire_billing_date || '')
  const days = daysLeft(exp)
  // the profile "status" field means different things on different portals: judge by what the account gets
  const verdict =
    String(p.blocked ?? '0') === '1'
      ? '❌ Blocked'
      : days !== null && days < 0
        ? '❌ Expired'
        : !live
          ? '❌ Not active (no channels)'
          : '✅ Active'
  const u = new URL(st.root)
  const summary: SummaryRow[] = [
    ['🌐', 'Portal', u.hostname],
    ['🔌', 'Port', u.port || (u.protocol === 'https:' ? '443' : '80')],
    ['⏲️', 'Timezone', String(p.default_timezone ?? '')],
    ['📡', 'Live Channels', liveCount],
    ['🎬', 'VOD', counts.VOD],
    ['📺', 'Series', counts.Series],
    ['🤝', 'Status', verdict],
    [
      '👴🏻',
      'Expiry',
      exp ? exp + (days !== null && days >= 0 ? ` (${days} days left)` : '') : 'Unknown'
    ],
    ['💳', 'Tariff', String(p.tariff_plan_id ?? p.tariff_plan ?? '')],
    ['👨‍👩‍👧‍👦', 'Max Connections', String(p.max_connections ?? '')]
  ]
  return { summary, categories, days_left: days }
}

/* ---------- sessions, item counts and fresh links ---------- */
const sessions = new Map<string, { st: Promise<Stalker>; at: number }>()
const key = (portal: string, mac: string): string => `${portal}|${mac.toUpperCase()}`

/** A logged-in client, reused for 30 minutes. */
export function session(portal: string, mac: string, fresh = false): Promise<Stalker> {
  const k = key(portal, mac)
  const s = sessions.get(k)
  if (!fresh && s && Date.now() - s.at < 30 * 60_000) return s.st
  const st = Stalker.login(portal, mac)
  sessions.set(k, { st, at: Date.now() })
  st.catch(() => sessions.delete(k))
  return st
}

export async function freshLink(portal: string, mac: string, cmd: string): Promise<string> {
  try {
    return await (await session(portal, mac)).link(cmd)
  } catch {
    return await (await session(portal, mac, true)).link(cmd)
  }
}

const countCache = new Map<string, Map<string, number>>()
let slots = 4 // counting requests at once, for all accounts together
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  while (slots <= 0) await sleep(50)
  slots--
  try {
    return await fn()
  } finally {
    slots++
  }
}

/** Item counts for movie / series categories (one request per category, so only on request). */
export async function stalkerCategoryCounts(
  portal: string,
  mac: string,
  kind: 'VOD' | 'Series',
  only?: string[] | null
): Promise<Record<string, number>> {
  const k = `${key(portal, mac)}|${kind}`
  const known = countCache.get(k) ?? new Map<string, number>()
  countCache.set(k, known)
  const want = only ? new Set(only) : null
  const st = await session(portal, mac)
  const t = kind === 'VOD' ? 'vod' : 'series'
  const cats = ((await st.call({ type: t, action: 'get_categories' })) as Obj[] | null) ?? []
  const todo = cats.filter(
    (c) =>
      String(c.id) !== '*' &&
      c.title &&
      (!want || want.has(String(c.title))) &&
      !known.has(String(c.title))
  )
  await pool(todo, 4, (c) =>
    slot(async () => {
      try {
        const js = (await st.call({
          type: t,
          action: 'get_ordered_list',
          category: String(c.id),
          p: '1'
        })) as Obj | null
        const n = Number(js?.total_items)
        if (Number.isFinite(n)) known.set(String(c.title), n)
      } catch {
        /* leave unknown */
      }
    })
  )
  return Object.fromEntries([...known].filter(([n]) => !want || want.has(n)))
}
