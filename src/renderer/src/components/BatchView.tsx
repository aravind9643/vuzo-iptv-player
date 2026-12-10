import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronDown,
  Copy,
  LayoutGrid,
  ListMusic,
  Rows3,
  Search,
  ExternalLink,
  Tv
} from 'lucide-react'
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import type { Detected, LinkResult } from '../../../shared/types'
import {
  KNAME,
  catHits,
  catKinds,
  clean,
  dateOnly,
  daysOf,
  junk,
  macOf,
  num,
  sval,
  termTest,
  why
} from '../lib/format'
import { checkAgain, setText } from '../lib/actions'
import { openSource } from '../lib/player'
import { setState, useStore, type SortKey } from '../lib/store'
import { CategoryPanel } from './Categories'
import { Button, CountUp, DaysPill, Dot, Pill, Seg, spring, useDebounced } from './ui'

export interface Row {
  x: LinkResult | null
  i: number
  l: Detected
}

const KEY: Record<SortKey, (o: Row) => number | string> = {
  i: (o) => o.i,
  link: (o) => macOf(o.x) || o.l.mac || o.l.url,
  ok: (o) => (o.x ? (o.x.ok ? 1 : 0) : -1),
  days: (o) => (o.x ? (daysOf(o.x) ?? -9999) : -99999),
  live: (o) => num(sval(o.x, 'Live Channels')),
  vod: (o) => num(sval(o.x, 'VOD')),
  series: (o) => num(sval(o.x, 'Series')),
  cats: (o) => o.x?.categories?.Live?.length ?? 0,
  conn: (o) => num(sval(o.x, 'Max Connections')),
  s: (o) => (o.x ? (o.x.seconds ?? 0) : 1e9)
}
export const SORTS: { v: string; label: string }[] = [
  { v: 'i:1', label: 'Original order' },
  { v: 'ok:-1', label: 'Working first' },
  { v: 'ok:1', label: 'Not working first' },
  { v: 'days:-1', label: 'Most days left' },
  { v: 'days:1', label: 'Fewest days left' },
  { v: 'live:-1', label: 'Most live channels' },
  { v: 'vod:-1', label: 'Most movies' },
  { v: 'series:-1', label: 'Most series' },
  { v: 'cats:-1', label: 'Most live categories' },
  { v: 'conn:-1', label: 'Most connections' },
  { v: 's:1', label: 'Fastest check' },
  { v: 'link:1', label: 'Link / MAC (A–Z)' }
]

/** Rows for a tab, filter and sort. Links still being checked go last. */
export function ordered(
  results: (LinkResult | null)[],
  links: Detected[],
  tab: string,
  sort: { k: SortKey; d: number },
  gq: string
): Row[] {
  const t = termTest(gq)
  const match = (o: Row): boolean =>
    !gq ||
    (!!o.x &&
      (catHits(o.x.categories, gq) > 0 || t([macOf(o.x), o.x.url, o.l.line, why(o.x)].join(' '))))
  const keep = (x: LinkResult | null): boolean =>
    tab === 'all' || (!!x && (tab === 'ok' ? x.ok : !x.ok))
  const rows = results
    .map((x, i) => ({ x, i, l: links[i] }))
    .filter((o) => (o.x ? keep(o.x) : tab === 'all' && !gq) && match(o))
  const key = KEY[sort.k]
  return rows.sort((a, b) => {
    if (!a.x !== !b.x) return a.x ? -1 : 1
    const p = key(a)
    const q = key(b)
    return (
      (typeof p === 'string' ? p.localeCompare(String(q)) : p - (q as number)) * sort.d || a.i - b.i
    )
  })
}

export function BatchView(): React.JSX.Element | null {
  const r = useStore((s) => s.result)
  const tab = useStore((s) => s.tab)
  const layout = useStore((s) => s.layout)
  const sort = useStore((s) => s.sort)
  const gq0 = useStore((s) => s.gq)
  const gq = useDebounced(gq0).trim()
  const [open, setOpen] = useState<Set<number>>(new Set())
  const res = r?.type === 'batch' ? r : null
  const rows = useMemo(
    () => (res ? ordered(res.results, res.links, tab, sort, gq) : []),
    [res, tab, sort, gq]
  )
  if (!res) return null

  const done = res.results.filter(Boolean) as LinkResult[]
  const ok = done.filter((x) => x.ok).length
  const soon = done.filter((x) => x.ok && (daysOf(x) ?? 999) < 30).length
  const hosts = new Set(res.links.map((l) => (l.url.match(/\/\/([^/]+)/) ?? [])[1] ?? l.url))
  const one = hosts.size === 1 ? [...hosts][0] : ''
  const toggle = (i: number): void =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })
  const doneRows = rows.filter((o) => o.x)
  const tabName = { all: 'all', ok: 'working', bad: 'not working' }[tab]

  return (
    <section className="mt-6">
      {res.saved && <SavedBanner time={res.saved.time} />}
      {/* KPI strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Links"
          value={res.results.length}
          sub={one ? `all on ${one}` : `${hosts.size} hosts`}
        />
        <Kpi
          label="Working"
          value={ok}
          tone="ok"
          sub={done.length ? `${Math.round((100 * ok) / done.length)}% of checked` : 'checking…'}
        />
        <Kpi
          label="Not working"
          value={done.length - ok}
          tone="bad"
          sub={`${res.results.length - done.length} still checking`}
        />
        <Kpi label="Expiring within 30 days" value={soon} tone="warn" sub="working accounts" />
      </div>

      {/* toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="field ring-focus flex h-10 min-w-[240px] flex-1 items-center gap-2 px-3 lg:max-w-[340px]">
          <Search size={15} className="text-faint" />
          <input
            id="gq"
            value={gq0}
            onChange={(e) => setState({ gq: e.target.value })}
            placeholder="Filter all: category, MAC, link…"
            className="w-full bg-transparent text-[13px] outline-none"
          />
        </div>
        <Seg
          value={tab}
          onChange={(v) => setState({ tab: v })}
          options={[
            { v: 'all', label: `All` },
            { v: 'ok', label: `Working ${ok}` },
            { v: 'bad', label: `Not working ${done.length - ok}` }
          ]}
        />
        <div className="flex-1" />
        <select
          value={`${sort.k}:${sort.d}`}
          onChange={(e) => {
            const [k, d] = e.target.value.split(':')
            setState({ sort: { k: k as SortKey, d: +d } })
          }}
          className="field h-10 cursor-pointer px-3 text-[13px]"
        >
          {SORTS.map((s) => (
            <option key={s.v} value={s.v}>
              Sort: {s.label}
            </option>
          ))}
        </select>
        <Seg
          value={layout}
          onChange={(v) => setState({ layout: v })}
          options={[
            { v: 'table', label: <Rows3 size={15} />, title: 'Table' },
            { v: 'cards', label: <LayoutGrid size={15} />, title: 'Cards' }
          ]}
        />
        <Button
          icon={<Copy size={14} />}
          disabled={!doneRows.length}
          onClick={() =>
            setState({ dialog: { type: 'copy', list: 'batch', title: `Copy ${tabName} links` } })
          }
        >
          Copy {tabName} ({doneRows.length})
        </Button>
      </div>
      {gq && (
        <div className="mb-2 px-1 text-[12.5px] text-muted">
          {rows.length} match “{gq}”
        </div>
      )}

      <AnimatePresence mode="wait">
        {layout === 'table' ? (
          <motion.div
            key="t"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="glass overflow-hidden rounded-2xl"
          >
            <Table
              rows={rows}
              one={!!one}
              open={open}
              toggle={toggle}
              gq={gq}
              history={res.history}
            />
          </motion.div>
        ) : (
          <motion.div
            key="c"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] items-start gap-3"
          >
            <AnimatePresence initial={false}>
              {rows.map((o, n) => (
                <Card
                  key={o.i}
                  o={o}
                  n={n}
                  one={!!one}
                  open={open.has(o.i) || catHits(o.x?.categories, gq) > 0}
                  toggle={() => toggle(o.i)}
                  gq={gq}
                  history={res.history}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      {!rows.length && <div className="py-16 text-center text-muted">Nothing here.</div>}
    </section>
  )
}

export function SavedBanner({ time }: { time: string }): React.JSX.Element {
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-4 flex items-center gap-3 rounded-2xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-4 py-3 text-[13px]"
    >
      <span>📂</span>
      <span>
        Saved check from <b>{time.slice(0, 16)}</b> — results as they were then
      </span>
      <div className="flex-1" />
      <Button size="sm" onClick={checkAgain}>
        Check again
      </Button>
    </motion.div>
  )
}

function Kpi({
  label,
  value,
  sub,
  tone
}: {
  label: string
  value: number
  sub?: string
  tone?: 'ok' | 'bad' | 'warn'
}): React.JSX.Element {
  return (
    <motion.div layout className="glass relative overflow-hidden rounded-2xl px-4 py-3.5">
      <div
        className={clsx(
          'absolute -right-6 -top-8 h-24 w-24 rounded-full blur-2xl',
          tone === 'ok'
            ? 'bg-ok/20'
            : tone === 'bad'
              ? 'bg-bad/18'
              : tone === 'warn'
                ? 'bg-warn/18'
                : 'bg-[var(--accent)]/20'
        )}
      />
      <div className="relative flex items-center gap-2 text-[12px] font-medium text-muted">
        {tone && <Dot tone={tone} />}
        {label}
      </div>
      <CountUp
        value={value}
        className="relative mt-0.5 block text-[26px] font-semibold tracking-tight"
      />
      {sub && <div className="relative truncate text-[11.5px] text-faint">{sub}</div>}
    </motion.div>
  )
}

const cell = (x: LinkResult, k: string): React.ReactNode => {
  const v = sval(x, k)
  return junk(v) ? <span className="text-faint">–</span> : String(v)
}

function Status({ x }: { x: LinkResult }): React.JSX.Element {
  return (
    <div>
      <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold">
        <Dot tone={x.ok ? 'ok' : 'bad'} />
        {x.ok ? 'Working' : 'Not working'}
      </span>
      {!x.ok && <div className="max-w-[240px] truncate text-[11.5px] text-muted">{why(x)}</div>}
    </div>
  )
}

function Actions({ x }: { x: LinkResult }): React.JSX.Element {
  return (
    <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      <Button
        size="sm"
        variant="ghost"
        icon={<Copy size={13} />}
        onClick={() =>
          setState({ dialog: { type: 'copy', list: [x], title: `Copy ${macOf(x) || 'account'}` } })
        }
      >
        Copy
      </Button>
      {x.ok && (x.kind === 'xtream' || x.kind === 'stalker') && (
        <Button
          size="sm"
          variant="ghost"
          icon={<ListMusic size={13} />}
          onClick={() => setState({ dialog: { type: 'playlist', acct: x } })}
        >
          Playlist
        </Button>
      )}
      {x.ok && (
        <Button
          size="sm"
          variant="ghost"
          icon={<Tv size={13} />}
          onClick={() => openSource(x.line)}
        >
          Watch
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        icon={<ExternalLink size={13} />}
        title="Open this one on its own"
        onClick={() => setText(x.line)}
      >
        Open
      </Button>
    </div>
  )
}

function Table({
  rows,
  one,
  open,
  toggle,
  gq,
  history
}: {
  rows: Row[]
  one: boolean
  open: Set<number>
  toggle: (i: number) => void
  gq: string
  history: string | null
}): React.JSX.Element {
  const done = rows.map((o) => o.x).filter(Boolean) as LinkResult[]
  const hide = (k: string): boolean => done.length > 0 && done.every((x) => junk(sval(x, k)))
  const cols = {
    live: !hide('Live Channels'),
    vod: !hide('VOD'),
    series: !hide('Series'),
    conn: !hide('Max Connections'),
    cats: done.some((x) => x.categories?.Live?.length)
  }
  const sort = useStore((s) => s.sort)
  const th = (k: SortKey, label: string, right = false): React.JSX.Element => (
    <th
      onClick={() =>
        setState({ sort: { k, d: sort.k === k ? -sort.d : ['i', 'link'].includes(k) ? 1 : -1 } })
      }
      className={clsx(
        'sticky top-0 z-10 cursor-pointer select-none whitespace-nowrap bg-[var(--panel-solid)] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider',
        right && 'text-right',
        sort.k === k ? 'text-[var(--accent)]' : 'text-faint hover:text-muted'
      )}
    >
      {label}
      {sort.k === k && (sort.d < 0 ? ' ↓' : ' ↑')}
    </th>
  )
  return (
    <div className="max-h-[calc(100vh-330px)] overflow-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line">
            {th('i', '#')}
            {th('link', one ? 'MAC' : 'Link')}
            {th('ok', 'Status')}
            {th('days', 'Expiry')}
            {cols.live && th('live', 'Live', true)}
            {cols.vod && th('vod', 'Movies', true)}
            {cols.series && th('series', 'Series', true)}
            {cols.cats && th('cats', 'Categories', true)}
            {cols.conn && th('conn', 'Conn', true)}
            {th('s', 'Time', true)}
            <th className="sticky top-0 z-10 bg-[var(--panel-solid)]" />
          </tr>
        </thead>
        <tbody>
          <AnimatePresence initial={false}>
            {rows.map(({ x, i, l }) => {
              const hits = catHits(x?.categories, gq)
              const isOpen = open.has(i) || hits > 0
              const label = one ? macOf(x) || l.mac || l.url : (x?.url ?? l.line)
              return [
                <motion.tr
                  key={i}
                  layout="position"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: x && !x.ok ? 0.78 : 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={spring}
                  onClick={() => x && catKinds(x.categories).length && toggle(i)}
                  className={clsx(
                    'group border-b border-line transition-colors hover:bg-panel2',
                    x && catKinds(x.categories).length && 'cursor-pointer'
                  )}
                >
                  <td className="tnum px-4 py-3 text-faint">{i + 1}</td>
                  <td className="mono max-w-[280px] truncate px-4 py-3 text-[12.5px]">{label}</td>
                  {!x ? (
                    <td colSpan={9} className="px-4 py-3">
                      <div className="shimmer h-3 w-2/3 rounded-full" />
                    </td>
                  ) : (
                    <>
                      <td className="px-4 py-3">
                        <Status x={x} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {junk(sval(x, 'Expiry')) || /^unknown/i.test(String(sval(x, 'Expiry'))) ? (
                          <span className="text-faint">–</span>
                        ) : (
                          <span className="mr-2">{dateOnly(sval(x, 'Expiry'))}</span>
                        )}
                        <DaysPill days={daysOf(x)} />
                      </td>
                      {cols.live && (
                        <td className="tnum px-4 py-3 text-right">{cell(x, 'Live Channels')}</td>
                      )}
                      {cols.vod && <td className="tnum px-4 py-3 text-right">{cell(x, 'VOD')}</td>}
                      {cols.series && (
                        <td className="tnum px-4 py-3 text-right">{cell(x, 'Series')}</td>
                      )}
                      {cols.cats && (
                        <td className="px-4 py-3 text-right">
                          {x.categories?.Live?.length ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent)]">
                              {x.categories.Live.length}
                              <motion.span animate={{ rotate: isOpen ? 180 : 0 }}>
                                <ChevronDown size={13} />
                              </motion.span>
                            </span>
                          ) : (
                            <span className="text-faint">–</span>
                          )}
                          {hits > 0 && (
                            <div className="mt-1">
                              <Pill tone="warn">{hits} match</Pill>
                            </div>
                          )}
                        </td>
                      )}
                      {cols.conn && (
                        <td className="tnum px-4 py-3 text-right">{cell(x, 'Max Connections')}</td>
                      )}
                      <td className="tnum px-4 py-3 text-right text-faint">{x.seconds}s</td>
                      <td className="px-3 py-2">
                        <Actions x={x} />
                      </td>
                    </>
                  )}
                </motion.tr>,
                x && isOpen && catKinds(x.categories).length ? (
                  <motion.tr
                    key={`c${i}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="border-b border-line bg-panel2"
                  >
                    <td />
                    <td colSpan={10} className="px-4 py-4">
                      <CategoryPanel
                        cats={x.categories!}
                        line={x.line}
                        kind={x.kind}
                        historyId={history}
                        index={i}
                        globalQ={gq}
                        compact
                        title={false}
                      />
                    </td>
                  </motion.tr>
                ) : null
              ]
            })}
          </AnimatePresence>
        </tbody>
      </table>
    </div>
  )
}

function Card({
  o,
  n,
  one,
  open,
  toggle,
  gq,
  history
}: {
  o: Row
  n: number
  one: boolean
  open: boolean
  toggle: () => void
  gq: string
  history: string | null
}): React.JSX.Element {
  const { x, l, i } = o
  const same = new Set(one ? ['Portal', 'Host', 'Port', 'Timezone'] : [])
  const facts = x
    ? clean(x.summary).filter(([, k, v]) => k !== 'Status' && !same.has(k) && !junk(v))
    : []
  const hits = catHits(x?.categories, gq)
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ ...spring, delay: Math.min(n, 12) * 0.025 }}
      whileHover={{ y: -2 }}
      className="glass overflow-hidden rounded-2xl"
    >
      <div
        className={clsx(
          'flex items-center gap-2 border-b border-line px-4 py-3',
          x &&
            (x.ok
              ? 'bg-gradient-to-r from-ok/12 to-transparent'
              : 'bg-gradient-to-r from-bad/10 to-transparent')
        )}
      >
        <Pill>{KNAME[x?.kind ?? l.kind] ?? 'Link'}</Pill>
        {x ? (
          <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold">
            <Dot tone={x.ok ? 'ok' : 'bad'} />
            {x.ok ? 'Working' : 'Not working'}
          </span>
        ) : (
          <span className="text-[12px] text-muted">Checking…</span>
        )}
        {x && <DaysPill days={daysOf(x)} />}
        <div className="flex-1" />
        {x && <span className="tnum text-[11.5px] text-faint">{x.seconds}s</span>}
      </div>
      <div className="space-y-3 px-4 py-3">
        <div className="mono truncate text-[12px] text-muted">
          {one ? `MAC ${macOf(x) || l.mac}` : (x?.url ?? l.line)}
        </div>
        {!x && (
          <div className="space-y-2">
            <div className="shimmer h-3 w-4/5 rounded-full" />
            <div className="shimmer h-3 w-3/5 rounded-full" />
          </div>
        )}
        {x?.error && (
          <div className="rounded-lg bg-bad/10 px-3 py-2 text-[12.5px] text-bad">{x.error}</div>
        )}
        {x && !x.error && !x.ok && <div className="text-[12.5px] text-bad">{why(x)}</div>}
        {facts.length > 0 && (
          <div className="grid grid-cols-2 gap-x-4">
            {facts.map(([e, k, v]) => (
              <div
                key={k}
                className={clsx(
                  'flex min-w-0 justify-between gap-2 border-b border-dashed border-line py-1 text-[12.5px]',
                  k === 'Expiry' && 'col-span-2'
                )}
              >
                <span className="whitespace-nowrap text-muted">
                  {e} {k}
                </span>
                <b className="tnum truncate font-semibold" title={String(v)}>
                  {k === 'Expiry' ? dateOnly(v) : String(v)}
                </b>
              </div>
            ))}
          </div>
        )}
        {x && catKinds(x.categories).length > 0 && (
          <div>
            <button
              onClick={toggle}
              className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--accent)]"
            >
              <motion.span animate={{ rotate: open ? 90 : 0 }}>▸</motion.span>
              {catKinds(x.categories)
                .map(
                  (k) =>
                    `${x.categories![k]!.length} ${k === 'Live' ? 'live' : k === 'VOD' ? 'movie' : 'series'}`
                )
                .join(' · ')}{' '}
              categories
              {hits > 0 && (
                <Pill tone="warn" className="ml-1">
                  {hits} match
                </Pill>
              )}
            </button>
            <AnimatePresence initial={false}>
              {open && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden pt-3"
                >
                  <CategoryPanel
                    cats={x.categories!}
                    line={x.line}
                    kind={x.kind}
                    historyId={history}
                    index={i}
                    globalQ={gq}
                    compact
                    title={false}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
      {x && (
        <div className="border-t border-line bg-panel2 px-2 py-1.5">
          <Actions x={x} />
        </div>
      )}
    </motion.div>
  )
}
