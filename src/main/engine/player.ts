import { createHash } from 'node:crypto'
import type { LoadStep, PEpg, PItem, PLibrary, PSection, PSeries } from '../../shared/types'
import { fileName, linkName, ownName, stalkerName, xtreamName } from '../../shared/playlistName'
import { detect } from './detect'
import { loadText, parseM3U, VOD } from './m3u'
import { groupShows, looksLikeEpisode } from './shows'
import { session } from './stalker'
import { xtreamApi, xtreamParts } from './xtream'

type Obj = Record<string, unknown>
const s = (v: unknown): string => (v === null || v === undefined ? '' : String(v)).trim()
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : [])
const hash = (t: string): string => createHash('sha1').update(t).digest('hex').slice(0, 12)
const b64 = (t: unknown): string => {
  const v = s(t)
  try {
    const d = Buffer.from(v, 'base64').toString('utf8')
    return /^[A-Za-z0-9+/=]+$/.test(v) && !d.includes('�') ? d : v
  } catch {
    return v
  }
}
export type LoadReport = (steps: LoadStep[], pct: number) => void

const mb = (n: number): string =>
  n < 1_048_576
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1_048_576).toFixed(n < 10_485_760 ? 1 : 0)} MB`
const count = (n: number, what: string): string => `${n.toLocaleString('en-US')} ${what}`

/** The steps of opening a playlist: what is happening, how far it got (reported a few times a second). */
class Steps {
  steps: LoadStep[]
  part: number[]
  private timer: NodeJS.Timeout | null = null
  constructor(
    labels: string[],
    private report?: LoadReport,
    /** how much of the whole each step is (downloads take most of the time) */
    private weight: number[] = labels.map(() => 1)
  ) {
    this.steps = labels.map((label) => ({ label, state: 'wait' }))
    this.part = labels.map(() => 0)
  }
  run(i: number, detail?: string): void {
    this.steps[i] = { ...this.steps[i], state: 'run', detail }
    this.emit()
  }
  done(i: number, detail?: string): void {
    this.steps[i] = { ...this.steps[i], state: 'done', detail }
    this.part[i] = 1
    this.emit(true)
  }
  fail(i: number, detail?: string): void {
    this.steps[i] = { ...this.steps[i], state: 'fail', detail }
    this.part[i] = 1
    this.emit(true)
  }
  /** a download inside step i: bytes so far and the expected total */
  bytes(i: number): (got: number, total: number) => void {
    return (got, total) => {
      if (total) this.part[i] = Math.min(0.95, got / total)
      this.steps[i] = {
        ...this.steps[i],
        state: 'run',
        detail: total ? `${mb(got)} of ${mb(total)}` : mb(got)
      }
      this.emit()
    }
  }
  private emit(now = false): void {
    if (!this.report) return
    if (now) {
      if (this.timer) clearTimeout(this.timer)
      this.timer = null
      return this.send()
    }
    this.timer ??= setTimeout(() => {
      this.timer = null
      this.send()
    }, 150)
  }
  private send(): void {
    const all = this.weight.reduce((a, b) => a + b, 0)
    const got = this.part.reduce((a, p, i) => a + p * this.weight[i], 0)
    const pct = Math.round((100 * got) / all)
    this.report?.(
      this.steps.map((s) => ({ ...s })),
      Math.min(99, pct)
    )
  }
}

function section(items: PItem[]): { groups: string[]; items: PItem[] } {
  return { groups: [...new Set(items.map((i) => i.group).filter(Boolean))], items }
}

/** Load everything a source offers into a library the player can browse. */
export async function loadLibrary(
  source: string,
  fmt: 'ts' | 'm3u8' = 'ts',
  report?: LoadReport
): Promise<PLibrary> {
  // "#m3u" on a link: read it as a plain playlist even when it looks like an Xtream account
  if (/^https?:\/\/\S+#m3u$/i.test(source.trim()))
    return m3uLibrary(source.trim().slice(0, -4), report).catch((e: Error): PLibrary => ({
      error: e.message,
      key: '',
      kind: 'm3u',
      title: '',
      sections: {}
    }))
  const first = source.trim().split(/\s*\n\s*/)
  const d = detect(first.length > 1 && !first[0].startsWith('#') ? first.join(' ') : first[0])
  try {
    if (d.kind === 'xtream' && d.user && d.pass)
      return await xtreamLibrary(d.url, d.user, d.pass, fmt, report)
    if (d.kind === 'stalker' && d.mac) return await stalkerLibrary(d.url, d.mac, report)
    return await m3uLibrary(source, report)
  } catch (e) {
    return { error: (e as Error).message, key: '', kind: 'm3u', title: '', sections: {} }
  }
}

async function m3uLibrary(source: string, report?: LoadReport): Promise<PLibrary> {
  const remote = /^https?:/i.test(source.trim())
  const st = new Steps(
    [
      remote ? 'Downloading the playlist' : 'Reading the playlist',
      'Finding channels',
      'Sorting live TV, films and series'
    ],
    report,
    remote ? [8, 1, 1] : [2, 1, 1]
  )
  st.run(0)
  let text: string
  try {
    text = await loadText(source.trim(), st.bytes(0))
  } catch (e) {
    st.fail(0, (e as Error).message)
    throw e
  }
  st.done(0, remote ? mb(text.length) : undefined)
  st.run(1)
  const { header, entries } = parseM3U(text)
  if (!entries.length) {
    st.fail(1, 'none found')
    throw new Error('No channels found in this playlist')
  }
  st.done(1, count(entries.length, 'entries'))
  st.run(2)
  const live: PItem[] = []
  const movies: PItem[] = []
  const series: PItem[] = []
  entries.forEach((e, i) => {
    const it: PItem = {
      id: `m${i}`,
      name: e.name,
      logo: e.logo,
      group: e.group || 'Other',
      url: e.url,
      ref: e.tvg_id
    }
    if (/\/series\//i.test(e.url)) series.push(it)
    // a file named like an episode ("… S01E02") belongs with the series, not the films
    else if (VOD.test(e.url))
      (!/\/movie\//i.test(e.url) && looksLikeEpisode(e.name) ? series : movies).push(it)
    else live.push(it)
  })
  const isUrl = /^https?:/i.test(source.trim())
  const isFile = !isUrl && !source.includes('\n') && /\.m3u8?$/i.test(source.trim())
  const sections: PLibrary['sections'] = {}
  if (live.length) sections.live = section(live)
  if (movies.length) sections.movies = section(movies)
  // series episodes in an M3U are single files: group them into shows with seasons
  const grouped = groupShows(series)
  if (grouped.items.length) sections.series = section(grouped.items)
  st.done(
    2,
    [
      live.length && count(live.length, 'live'),
      movies.length && count(movies.length, 'films'),
      grouped.items.length && count(grouped.items.length, 'series')
    ]
      .filter(Boolean)
      .join(' · ')
  )
  return {
    key: `m3u:${hash(isUrl || isFile ? source.trim() : text.slice(0, 20000))}`,
    kind: 'm3u',
    title:
      ownName(text) ||
      (isUrl
        ? linkName(source.trim())
        : isFile
          ? fileName(source)
          : `Pasted playlist (${entries.length})`),
    sections,
    shows: Object.keys(grouped.shows).length ? grouped.shows : undefined,
    epgUrl: (header['url-tvg'] || header['x-tvg-url'] || '').split(',')[0].trim() || undefined
  }
}

async function xtreamLibrary(
  server: string,
  user0: string,
  pw0: string,
  fmt: 'ts' | 'm3u8',
  report?: LoadReport
): Promise<PLibrary> {
  const { base, user, pw } = xtreamParts(server, user0, pw0)
  const st = new Steps(['Signing in', 'Live channels', 'Films', 'Series'], report, [1, 3, 3, 3])
  const api = (a: string, t = 60, step?: number): Promise<unknown> =>
    xtreamApi(base, user, pw, a, t, step === undefined ? undefined : st.bytes(step)).then(
      (r) => r.data
    )
  st.run(0)
  let info: Obj | null
  try {
    info = (await api('', 20)) as Obj | null
  } catch (e) {
    st.fail(0, (e as Error).message)
    throw e
  }
  const ui = (info?.user_info ?? {}) as Obj
  if (!info || s(ui.auth) === '0') {
    st.fail(0, 'refused')
    throw new Error('Login refused by the server')
  }
  const exp = Number(ui.exp_date) * 1000
  st.done(
    0,
    exp
      ? `account until ${new Date(exp).toLocaleDateString('en-GB', { dateStyle: 'medium' })}`
      : 'ok'
  )
  const p = `${encodeURIComponent(user)}/${encodeURIComponent(pw)}`
  const names = async (a: string): Promise<Map<string, string>> =>
    new Map(arr(await api(a, 30)).map((c) => [s(c.category_id), s(c.category_name)]))
  // each kind of content is one step: its categories and its list, fetched side by side
  const part = async (
    i: number,
    cats: string,
    list: string,
    what: string,
    optional: boolean
  ): Promise<[Map<string, string>, Obj[]]> => {
    st.run(i)
    try {
      const [c, l] = await Promise.all([names(cats), api(list, 120, i).then(arr)])
      st.done(i, count(l.length, what))
      return [c, l]
    } catch (e) {
      if (!optional) {
        st.fail(i, (e as Error).message)
        throw e
      }
      st.fail(i, 'not available')
      return [new Map(), []]
    }
  }
  const [[lc, ls], [vc, vs], [sc, ss]] = await Promise.all([
    part(1, 'get_live_categories', 'get_live_streams', 'channels', false),
    part(2, 'get_vod_categories', 'get_vod_streams', 'films', true),
    part(3, 'get_series_categories', 'get_series', 'series', true)
  ])
  const order = (m: Map<string, string>, items: PItem[]): { groups: string[]; items: PItem[] } => {
    const used = new Set(items.map((i) => i.group))
    return {
      groups: [...m.values()].filter((g) => used.has(g)).concat(used.has('Other') ? ['Other'] : []),
      items
    }
  }
  const live: PItem[] = ls.map((c) => ({
    id: `l${s(c.stream_id)}`,
    name: s(c.name),
    logo: s(c.stream_icon),
    group: lc.get(s(c.category_id)) || 'Other',
    url: `${base}/live/${p}/${s(c.stream_id)}.${fmt}`,
    ref: s(c.stream_id),
    num: Number(c.num) || undefined,
    epg: s(c.epg_channel_id) || undefined,
    archive: Number(c.tv_archive) === 1 ? Number(c.tv_archive_duration) || 3 : undefined
  }))
  const movies: PItem[] = vs.map((c) => ({
    id: `v${s(c.stream_id)}`,
    name: s(c.name),
    logo: s(c.stream_icon),
    group: vc.get(s(c.category_id)) || 'Other',
    url: `${base}/movie/${p}/${s(c.stream_id)}.${s(c.container_extension) || 'mp4'}`,
    ref: s(c.stream_id),
    rating: s(c.rating) || undefined
  }))
  const series: PItem[] = ss.map((c) => ({
    id: `s${s(c.series_id)}`,
    name: s(c.name),
    logo: s(c.cover),
    group: sc.get(s(c.category_id)) || 'Other',
    url: '',
    ref: s(c.series_id),
    rating: s(c.rating) || undefined,
    year: s(c.releaseDate ?? c.year).slice(0, 4) || undefined
  }))
  const sections: PLibrary['sections'] = {}
  if (live.length) sections.live = order(lc, live)
  if (movies.length) sections.movies = order(vc, movies)
  if (series.length) sections.series = order(sc, series)
  return {
    key: `xt:${hash(`${base}|${user}`)}`,
    kind: 'xtream',
    title: xtreamName(base, user),
    sections,
    epgUrl: `${base}/xmltv.php?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pw)}`,
    timeshift: `${base}/timeshift/${p}`
  }
}

async function stalkerLibrary(portal: string, mac: string, report?: LoadReport): Promise<PLibrary> {
  const steps = new Steps(['Signing in to the portal', 'Channels and categories'], report, [1, 4])
  steps.run(0)
  let st: Awaited<ReturnType<typeof session>>
  try {
    st = await session(portal, mac)
  } catch (e) {
    steps.fail(0, (e as Error).message)
    throw e
  }
  steps.done(0, 'ok')
  steps.run(1)
  const [genres, data] = await Promise.all([st.genres(), st.allChannels()]).catch((e) => {
    steps.fail(1, (e as Error).message)
    throw e
  })
  steps.done(1, count(data.length, 'channels'))
  const live: PItem[] = data.map((c, i) => ({
    id: `k${s(c.id) || i}`,
    name: s(c.name),
    logo: s(c.logo),
    group: genres.get(s(c.tv_genre_id)) || 'Other',
    url: '',
    cmd: s(c.cmd),
    ref: s(c.id),
    num: Number(c.number) || undefined
  }))
  if (!live.length) throw new Error('The portal returned no channels for this MAC')
  const used = new Set(live.map((i) => i.group))
  return {
    key: `st:${hash(`${portal}|${mac.toUpperCase()}`)}`,
    kind: 'stalker',
    title: stalkerName(portal, mac),
    sections: {
      live: {
        groups: [...genres.values()]
          .filter((g) => used.has(g))
          .concat(used.has('Other') ? ['Other'] : []),
        items: live
      }
    },
    note: 'Stalker: live TV only.'
  }
}

export async function seriesInfo(source: string, id: string): Promise<PSeries> {
  const d = detect(source.trim().split(/\s+/)[0])
  const { base, user, pw } = xtreamParts(d.url, d.user, d.pass)
  try {
    const r = (
      await xtreamApi(base, user, pw, `get_series_info&series_id=${encodeURIComponent(id)}`, 30)
    ).data as Obj
    const info = (r?.info ?? {}) as Obj
    const eps = (r?.episodes ?? {}) as Record<string, Obj[]>
    const p = `${encodeURIComponent(user)}/${encodeURIComponent(pw)}`
    const episodes = Object.entries(eps).flatMap(([season, list]) =>
      arr(list).map((e) => {
        const ei = (e.info ?? {}) as Obj
        return {
          id: s(e.id),
          season,
          num: Number(e.episode_num) || 0,
          title: s(e.title),
          url: `${base}/series/${p}/${s(e.id)}.${s(e.container_extension) || 'mp4'}`,
          plot: s(ei.plot) || undefined,
          duration: s(ei.duration) || undefined,
          image: s(ei.movie_image) || undefined
        }
      })
    )
    const seasons = [...new Set(episodes.map((e) => e.season))].sort(
      (a, b) => Number(a) - Number(b)
    )
    return { plot: s(info.plot), cover: s(info.cover), seasons, episodes }
  } catch (e) {
    return { error: (e as Error).message, seasons: [], episodes: [] }
  }
}

/** Now / next programmes for one channel. */
export async function epg(source: string, kind: PLibrary['kind'], ref: string): Promise<PEpg[]> {
  try {
    if (kind === 'xtream') {
      const d = detect(source.trim().split(/\s+/)[0])
      const { base, user, pw } = xtreamParts(d.url, d.user, d.pass)
      const r = (
        await xtreamApi(
          base,
          user,
          pw,
          `get_short_epg&stream_id=${encodeURIComponent(ref)}&limit=6`,
          15
        )
      ).data as Obj
      return arr(r?.epg_listings).map((e) => ({
        title: b64(e.title),
        desc: b64(e.description) || undefined,
        start: Number(e.start_timestamp) * 1000,
        end: Number(e.stop_timestamp) * 1000
      }))
    }
    if (kind === 'stalker') {
      const d = detect(source)
      const st = await session(d.url, d.mac!)
      const r = (await st.call({ type: 'itv', action: 'get_short_epg', ch_id: ref, size: '6' })) as
        Obj[] | Obj
      const list = Array.isArray(r) ? r : arr((r as Obj)?.data)
      return list.map((e) => ({
        title: s(e.name),
        desc: s(e.descr) || undefined,
        start: Number(e.start_timestamp) * 1000,
        end: Number(e.stop_timestamp) * 1000
      }))
    }
  } catch {
    /* no guide */
  }
  return []
}

export type { PSection }

/** What an Xtream server knows about one film. */
export async function vodInfo(
  source: string,
  id: string
): Promise<import('../../shared/types').PDetails> {
  const d = detect(source.trim().split(/\s+/)[0])
  const { base, user, pw } = xtreamParts(d.url, d.user, d.pass)
  try {
    const r = (await xtreamApi(base, user, pw, `get_vod_info&vod_id=${encodeURIComponent(id)}`, 20))
      .data as Obj
    const i = (r?.info ?? {}) as Obj
    const bd = Array.isArray(i.backdrop_path)
      ? s((i.backdrop_path as unknown[])[0])
      : s(i.backdrop_path)
    return {
      title: s(i.name ?? (r?.movie_data as Obj)?.name),
      plot: s(i.plot ?? i.description) || undefined,
      year: s(i.releasedate ?? i.release_date).slice(0, 4) || undefined,
      rating: s(i.rating) || undefined,
      genre: s(i.genre) || undefined,
      duration: s(i.duration) || undefined,
      director: s(i.director) || undefined,
      cast: s(i.cast ?? i.actors)
        .split(/,\s*/)
        .filter(Boolean)
        .slice(0, 12)
        .map((name) => ({ name })),
      poster: s(i.movie_image ?? i.cover_big) || undefined,
      backdrop: bd || undefined,
      trailer: s(i.youtube_trailer) || undefined,
      source: 'server'
    }
  } catch (e) {
    return { error: (e as Error).message }
  }
}
