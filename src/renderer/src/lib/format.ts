import type { CatKind, Categories, LinkResult, SummaryRow } from '../../../shared/types'

export const fmt = (n: unknown): string => (Number(n) || 0).toLocaleString()
export const KNAME: Record<string, string> = { m3u: 'M3U', xtream: 'Xtream', stalker: 'Stalker' }
export const CAT_LABEL: Record<CatKind, string> = {
  Live: 'Live TV',
  VOD: 'Movies',
  Series: 'Series'
}
export const CAT_KINDS: CatKind[] = ['Live', 'VOD', 'Series']

export const clean = (list?: SummaryRow[]): SummaryRow[] =>
  (list ?? []).filter((r) => r[2] !== '' && r[2] != null)
/** values that carry no information for an account */
export const junk = (v: unknown): boolean =>
  v === '' ||
  v == null ||
  v === 0 ||
  /^(0|n\/a|unknown|none)$/i.test(String(v).trim()) ||
  /^0000-00-00/.test(String(v))
export const sval = (x: LinkResult | null | undefined, k: string): string | number | undefined =>
  clean(x?.summary).find((r) => r[1] === k)?.[2]
export const sv = (x: LinkResult, k: string): string => {
  const v = sval(x, k)
  return junk(v) || /^unknown$/i.test(String(v)) ? '' : String(v)
}
export const why = (x: LinkResult): string =>
  x.error || String(sval(x, 'Status') ?? '').replace(/^[✅❌]\s*/u, '')
export const daysOf = (x: LinkResult | null | undefined): number | null => {
  if (!x) return null
  if (x.days_left !== undefined && x.days_left !== null) return x.days_left
  const m = String(sval(x, 'Expiry') ?? '').match(/\((\d+) days left\)/)
  return m ? +m[1] : null
}
export const dateOnly = (v: unknown): string =>
  String(v ?? '')
    .replace(/\s*\(.*\)/, '')
    .replace(/,?\s*\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?$/i, '')
export const num = (v: unknown): number => {
  const n = parseInt(String(v ?? '').replace(/,/g, ''))
  return Number.isNaN(n) ? -1 : n
}
export const splitUrl = (x: LinkResult): { link: string; mac: string } => {
  const [link, mac] = String(x.url || '').split(/\s+·\s+MAC\s+/)
  return { link: link || '', mac: mac || '' }
}
export const macOf = (x: LinkResult | null | undefined): string => (x ? splitUrl(x).mac : '')
export const hostOf = (u: string): string => {
  try {
    return new URL(u).host
  } catch {
    return u
  }
}
export const catKinds = (c?: Categories): CatKind[] => CAT_KINDS.filter((k) => c?.[k]?.length)

/** "nba, us|, -adult": any of the plain terms, none of the "-" terms */
export function termTest(q: string): (name: string) => boolean {
  const t = q
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const inc = t.filter((s) => !s.startsWith('-'))
  const exc = t
    .filter((s) => s.startsWith('-'))
    .map((s) => s.slice(1).trim())
    .filter(Boolean)
  return (n) => {
    const s = n.toLowerCase()
    return (!inc.length || inc.some((x) => s.includes(x))) && !exc.some((x) => s.includes(x))
  }
}
export const catHits = (c: Categories | undefined, q: string): number => {
  if (!q.trim()) return 0
  const t = termTest(q)
  return catKinds(c).reduce((n, k) => n + c![k]!.filter(([name]) => t(name)).length, 0)
}

/* ---------------- copy formats ---------------- */
export interface CopyOptions {
  header: boolean
  status: boolean
  link: boolean
  mac: boolean
  expiry: boolean
  counts: boolean
  conn: boolean
  details: boolean
  catsum: boolean
  catnames: boolean
  catcounts: boolean
  layout: 'block' | 'line' | 'md'
}
export interface CopyFilter {
  q: string
  kinds: Record<CatKind, boolean>
  onlyHits: boolean
  catsort: 'server' | 'az' | 'items'
}
const P = (o: Partial<CopyOptions>): CopyOptions => ({
  header: true,
  status: true,
  link: true,
  mac: true,
  expiry: true,
  counts: true,
  conn: true,
  details: true,
  catsum: true,
  catnames: false,
  catcounts: true,
  layout: 'block',
  ...o
})
export const PRESETS: Record<string, { label: string; o: CopyOptions }> = {
  full: { label: 'Full summary', o: P({}) },
  cats: { label: 'With categories + counts', o: P({ catnames: true }) },
  urlmac: {
    label: 'URL + MAC only',
    o: P({
      header: false,
      status: false,
      expiry: false,
      counts: false,
      conn: false,
      details: false,
      catsum: false,
      catcounts: false,
      layout: 'line'
    })
  },
  line: {
    label: 'One line each',
    o: P({
      link: false,
      conn: false,
      details: false,
      catsum: false,
      catcounts: false,
      layout: 'line'
    })
  },
  md: {
    label: 'Markdown table',
    o: P({ link: false, details: false, catcounts: false, layout: 'md' })
  }
}

const HANDLED = new Set([
  'Status',
  'Portal',
  'Host',
  'Port',
  'Expiry',
  'Live Channels',
  'VOD',
  'Series',
  'Movies & Series',
  'Max Connections',
  'Active Connections',
  'Created'
])
const statusLine = (x: LinkResult): string =>
  x.error ? '❌ ' + x.error : x.ok ? '✅ Working' : '❌ ' + (why(x) || 'Not working')
export const expLine = (x: LinkResult): string => {
  const e = sv(x, 'Expiry')
  const d = daysOf(x)
  if (!e) return ''
  return (
    dateOnly(e) + (d === null ? '' : d < 0 ? ' (expired)' : ` (${d} day${d === 1 ? '' : 's'} left)`)
  )
}
/** displayed link without secrets, and the original portal for Stalker */
export function parts(x: LinkResult): { link: string; mac: string } {
  const { link, mac } = splitUrl(x)
  if (x.kind === 'stalker') return { link: x.line.match(/https?:\/\/\S+/)?.[0] ?? link, mac }
  return { link: x.line || link, mac: '' }
}
const countParts = (x: LinkResult): [string, string][] =>
  (
    [
      ['📺 Live', sv(x, 'Live Channels')],
      ['🎬 Movies', sv(x, 'VOD') || sv(x, 'Movies & Series')],
      ['🎞️ Series', sv(x, 'Series')]
    ] as [string, string][]
  ).filter((c) => c[1])

function catLines(x: LinkResult, o: CopyOptions, q: string): string[] {
  const L: string[] = []
  const kinds = catKinds(x.categories)
  if (o.catsum && kinds.length)
    L.push(
      (q ? '🗂️ Matching categories: ' : '🗂️ Categories: ') +
        kinds
          .map(
            (k) =>
              `${x.categories![k]!.length} ${k === 'Live' ? 'live' : k === 'VOD' ? 'movie' : 'series'}`
          )
          .join(' · ')
    )
  if (q && !o.catnames && kinds.length) {
    const m = kinds.flatMap((k) =>
      x.categories![k]!.map(([n, c]) => (c !== null && o.catcounts ? `${n} (${fmt(c)})` : n))
    )
    L.push(
      `🔎 Matching “${q}”: ${m.slice(0, 20).join(', ')}${m.length > 20 ? ` … +${m.length - 20} more` : ''}`
    )
  }
  if (o.catnames)
    for (const k of kinds) {
      L.push('', `${CAT_LABEL[k]} categories (${x.categories![k]!.length}):`)
      for (const [n, c] of x.categories![k]!)
        L.push(`  • ${n}${o.catcounts && c !== null ? ` (${fmt(c)})` : ''}`)
    }
  return L
}

export function acctText(x: LinkResult, o: CopyOptions, q = ''): string {
  const { link, mac } = parts(x)
  const L: string[] = []
  const add = (icon: string, k: string, v: string): void => {
    if (v) L.push(`${icon} ${k}: ${v}`)
  }
  if (o.status) L.push(`${(KNAME[x.kind] || 'Link').toUpperCase()} · ${statusLine(x)}`)
  if (o.link)
    add(
      '🌐',
      x.kind === 'stalker' ? 'Portal' : x.kind === 'xtream' ? 'Server' : 'Playlist',
      x.kind === 'stalker' ? link : splitUrl(x).link
    )
  if (o.mac) add('🔑', 'MAC', mac)
  if (x.error) return L.join('\n')
  if (o.expiry) add('📅', 'Expires', expLine(x))
  if (o.counts) {
    const c = countParts(x)
    if (c.length) L.push(c.map(([k, v]) => `${k} ${v}`).join(' · '))
  }
  if (o.conn) {
    const act = sv(x, 'Active Connections')
    const max = sv(x, 'Max Connections')
    add('👥', 'Connections', max ? (act ? `${act} / ${max} in use` : `max ${max}`) : '')
  }
  if (o.details)
    for (const [i, k, v] of clean(x.summary)) if (!HANDLED.has(k) && !junk(v)) add(i, k, String(v))
  L.push(...catLines(x, o, q))
  return L.join('\n')
}

function lineText(x: LinkResult, o: CopyOptions): string {
  const { link, mac } = parts(x)
  const id = [o.link ? link : '', o.mac ? mac : ''].filter(Boolean).join(' ')
  if (!o.status && !o.expiry && !o.counts && !o.conn && !o.catsum) return id // exactly what a player accepts
  const f = [id]
  if (x.error || !x.ok) f.push(x.error || why(x))
  else {
    if (o.expiry && expLine(x)) f.push(expLine(x))
    if (o.counts)
      for (const [k, v] of countParts(x)) f.push(`${v} ${k.split(' ')[1].toLowerCase()}`)
    if (o.conn && sv(x, 'Max Connections')) f.push(`max ${sv(x, 'Max Connections')} conn`)
    if (o.catsum && x.categories?.Live?.length)
      f.push(`${x.categories.Live.length} live categories`)
  }
  return (o.status ? (x.ok ? '✅ ' : '❌ ') : '') + f.filter(Boolean).join('  ·  ')
}

const mdCell = (v: unknown): string => String(v ?? '').replace(/\|/g, '\\|') || '–'
function mdText(list: LinkResult[], o: CopyOptions): string {
  const cols: [string, (x: LinkResult, n: number) => unknown][] = [['#', (_, n) => n + 1]]
  if (o.mac || !o.link) cols.push(['Account', (x) => parts(x).mac || splitUrl(x).link])
  if (o.link)
    cols.push([
      list.some((x) => x.kind === 'stalker') ? 'Portal' : 'Link',
      (x) => (x.kind === 'stalker' ? parts(x).link : splitUrl(x).link)
    ])
  if (o.status) cols.push(['Status', (x) => (x.ok ? '✅ Working' : '❌ ' + (x.error || why(x)))])
  if (o.expiry)
    cols.push(
      ['Expires', (x) => dateOnly(sv(x, 'Expiry'))],
      [
        'Days left',
        (x) => {
          const d = daysOf(x)
          return d === null ? '' : d < 0 ? 'expired' : d
        }
      ]
    )
  if (o.counts)
    cols.push(
      ['Live', (x) => sv(x, 'Live Channels')],
      ['Movies', (x) => sv(x, 'VOD') || sv(x, 'Movies & Series')],
      ['Series', (x) => sv(x, 'Series')]
    )
  if (o.conn) cols.push(['Max conn', (x) => sv(x, 'Max Connections')])
  if (o.catsum) cols.push(['Live categories', (x) => x.categories?.Live?.length || ''])
  const right = new Set([
    '#',
    'Days left',
    'Live',
    'Movies',
    'Series',
    'Max conn',
    'Live categories'
  ])
  return (
    `| ${cols.map((c) => c[0]).join(' | ')} |\n|${cols.map((c) => (right.has(c[0]) ? '---:' : '---')).join('|')}|\n` +
    list.map((x, n) => `| ${cols.map((c) => mdCell(c[1](x, n))).join(' | ')} |`).join('\n')
  )
}

/** categories after the copy filter (keywords, kinds, sort) */
export function shapeCats(c: Categories | undefined, f: CopyFilter): Categories {
  const ok = termTest(f.q)
  const out: Categories = {}
  for (const k of CAT_KINDS) {
    if (!c?.[k] || !f.kinds[k]) continue
    let l = c[k]!.filter(([n]) => ok(n))
    if (f.catsort === 'az') l = [...l].sort((a, b) => a[0].localeCompare(b[0]))
    else if (f.catsort === 'items') l = [...l].sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1))
    if (l.length) out[k] = l
  }
  return out
}

export function copyText(
  list0: LinkResult[],
  o: CopyOptions,
  f?: CopyFilter,
  scope = ''
): { text: string; count: number } {
  let list = list0
  const q = f?.q.trim() ?? ''
  if (f) {
    list = list.map((x) => ({ ...x, categories: shapeCats(x.categories, f) }))
    if (q && f.onlyHits) list = list.filter((x) => catKinds(x.categories).length)
  }
  const ok = list.filter((x) => x.ok).length
  const bad = list.length - ok
  const now = new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  const tot = [ok ? `✅ ${ok} working` : '', bad ? `❌ ${bad} not working` : '']
    .filter(Boolean)
    .join(' · ')
  const notes = [scope, q ? `categories “${q}”` : ''].filter(Boolean).join(', ')
  const head = !o.header
    ? ''
    : list.length === 1
      ? `IPTV check · ${now}`
      : `IPTV check · ${now}\n${list.length} accounts · ${tot}${notes ? ` (${notes})` : ''}`
  const RULE = '━━━━━━━━━━━━━━━━━━━━'
  let body: string
  if (o.layout === 'line')
    body = list
      .map((x) => lineText(x, o))
      .filter(Boolean)
      .join('\n')
  else if (o.layout === 'md') body = mdText(list, o)
  else body = list.map((x) => acctText(x, o, q)).join(list.length > 1 ? `\n${RULE}\n` : '\n')
  const text = head
    ? o.layout === 'block' && list.length > 1
      ? `${head}\n${RULE}\n${body}`
      : `${head}\n\n${body}`
    : body
  return { text, count: list.length }
}
