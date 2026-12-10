import { motion } from 'motion/react'
import { Copy, Download, Search } from 'lucide-react'
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import type { StreamRow, StreamStatus } from '../../../shared/types'
import { fmt, termTest } from '../lib/format'
import { copy, setState, toast, useStore } from '../lib/store'
import { SavedBanner } from './BatchView'
import { Button, CountUp, Dot, Donut, Hl, Modal, ModalHeader, Seg, useDebounced } from './ui'

export const ST: Record<
  StreamStatus,
  { label: string; tone: 'ok' | 'bad' | 'warn' | 'mute' | 'orange'; color: string }
> = {
  ok: { label: 'Working', tone: 'ok', color: 'var(--color-ok)' },
  blocked: { label: 'Blocked', tone: 'orange', color: 'var(--color-orange)' },
  broken: { label: 'Broken', tone: 'warn', color: 'var(--color-warn)' },
  dead: { label: 'Dead', tone: 'bad', color: 'var(--color-bad)' },
  unknown: { label: 'Unknown', tone: 'mute', color: 'var(--color-mute)' }
}
const ORDER: StreamStatus[] = ['ok', 'blocked', 'broken', 'dead', 'unknown']
const PAGE = 300

type Col = 'i' | 'name' | 'group' | 'status' | 'ms' | 'resolution'

export function StreamsView(): React.JSX.Element | null {
  const r = useStore((s) => s.result)
  const [filter, setFilter] = useState<'all' | StreamStatus>('all')
  const [group, setGroup] = useState('')
  const [q0, setQ] = useState('')
  const q = useDebounced(q0).trim()
  const [sort, setSort] = useState<{ k: Col; d: number }>({ k: 'i', d: 1 })
  const [shown, setShown] = useState(PAGE)
  const res = r?.type === 'streams' ? r : null
  const rows = res?.rows ?? []

  const counts = useMemo(() => {
    const c: Record<StreamStatus, number> = { ok: 0, blocked: 0, broken: 0, dead: 0, unknown: 0 }
    for (const x of rows) c[x.status]++
    return c
  }, [rows])
  const groups = useMemo(
    () => [...new Set(rows.map((x) => x.group))].filter(Boolean).sort(),
    [rows]
  )
  const list = useMemo(() => {
    const t = termTest(q)
    const l = rows.filter(
      (x) =>
        (filter === 'all' || x.status === filter) &&
        (!group || x.group === group) &&
        (!q || t(`${x.name} ${x.group}`))
    )
    const key = (x: StreamRow): string | number =>
      sort.k === 'status'
        ? ORDER.indexOf(x.status)
        : sort.k === 'ms'
          ? x.ms === ''
            ? 1e9
            : x.ms
          : sort.k === 'resolution'
            ? parseInt(x.resolution.split('x')[1] ?? '0') || 0
            : sort.k === 'i'
              ? x.i
              : x[sort.k]
    return l.sort((a, b) => {
      const p = key(a)
      const v = key(b)
      return (
        (typeof p === 'string' ? p.localeCompare(String(v)) : p - (v as number)) * sort.d ||
        a.i - b.i
      )
    })
  }, [rows, filter, group, q, sort])
  if (!res) return null

  const pct = res.total ? res.done / res.total : 0
  const exp = async (fmt: 'm3u' | 'csv', which: 'ok' | 'playable' | 'all'): Promise<void> => {
    if (!res.start.job && !res.history) return toast('Nothing to export', 'bad')
    const out = await window.api.streams.export({ id: res.start.job ?? res.history!, fmt, which })
    if (out.saved) toast(`Saved ${out.saved}`, 'ok')
    else if (out.error) toast(out.error, 'bad')
  }
  const th = (k: Col, label: string, right = false): React.JSX.Element => (
    <th
      onClick={() => setSort({ k, d: sort.k === k ? -sort.d : 1 })}
      className={clsx(
        'sticky top-0 z-10 cursor-pointer select-none bg-[var(--panel-solid)] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider',
        right && 'text-right',
        sort.k === k ? 'text-[var(--accent)]' : 'text-faint hover:text-muted'
      )}
    >
      {label}
      {sort.k === k && (sort.d < 0 ? ' ↓' : ' ↑')}
    </th>
  )

  return (
    <section className="mt-6 space-y-4">
      {res.saved && <SavedBanner time={res.saved.time} />}
      <div className="glass flex flex-wrap items-center gap-6 rounded-3xl p-5">
        <Donut parts={ORDER.map((s) => ({ value: counts[s], color: ST[s].color }))}>
          <div className="text-center">
            <CountUp value={Math.round(pct * 100)} className="text-[26px] font-semibold" />
            <span className="text-[14px] text-muted">%</span>
            <div className="text-[11px] text-faint">{res.running ? 'checked' : 'done'}</div>
          </div>
        </Donut>
        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {ORDER.map((s) => (
            <button
              key={s}
              onClick={() => setFilter(filter === s ? 'all' : s)}
              className={clsx(
                'rounded-2xl border px-4 py-3 text-left transition-colors',
                filter === s
                  ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]'
                  : 'border-line bg-panel2 hover:border-[var(--line-2)]'
              )}
            >
              <div className="flex items-center gap-2 text-[12px] font-medium text-muted">
                <Dot tone={ST[s].tone} />
                {ST[s].label}
              </div>
              <CountUp
                value={counts[s]}
                className="block text-[22px] font-semibold tracking-tight"
              />
            </button>
          ))}
        </div>
        <div className="w-full text-[12px] text-faint">
          {fmt(res.done)} of {fmt(res.total)} streams · {res.seconds}s
          {res.start.groups ? ` · ${fmt(res.start.groups)} groups` : ''}
          {res.start.skipped ? ` · ${fmt(res.start.skipped)} movies/series skipped` : ''}
          {res.start.cut ? ` · limited to the first ${fmt(res.total)}` : ''}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="field flex h-10 min-w-[220px] flex-1 items-center gap-2 px-3 lg:max-w-[320px]">
          <Search size={15} className="text-faint" />
          <input
            value={q0}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter channels: name, group…"
            className="w-full bg-transparent text-[13px] outline-none"
          />
        </div>
        <Seg
          value={filter}
          onChange={setFilter}
          options={[
            { v: 'all', label: 'All' },
            ...ORDER.filter((s) => counts[s]).map((s) => ({
              v: s,
              label: `${ST[s].label} ${fmt(counts[s])}`
            }))
          ]}
        />
        {groups.length > 1 && (
          <select
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            className="field h-10 max-w-[220px] cursor-pointer px-3 text-[13px]"
          >
            <option value="">All groups ({groups.length})</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        )}
        <div className="flex-1" />
        <Button
          icon={<Copy size={14} />}
          disabled={!list.length}
          onClick={() =>
            copy(
              list.map((x) => `${x.name}\t${x.url}`).join('\n'),
              `Copied ${fmt(list.length)} streams`
            )
          }
        >
          Copy {fmt(list.length)}
        </Button>
        <Button
          icon={<Download size={14} />}
          disabled={res.running || !counts.ok}
          onClick={() => exp('m3u', 'ok')}
        >
          Working .m3u
        </Button>
        <Button variant="ghost" disabled={res.running} onClick={() => exp('csv', 'all')}>
          CSV report
        </Button>
      </div>

      <div className="glass overflow-hidden rounded-2xl">
        <div className="max-h-[calc(100vh-360px)] overflow-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line">
                {th('i', '#')}
                {th('name', 'Channel')}
                {th('group', 'Group')}
                {th('status', 'Status')}
                {th('ms', 'Response', true)}
                {th('resolution', 'Quality', true)}
              </tr>
            </thead>
            <tbody>
              {list.slice(0, shown).map((x) => (
                <motion.tr
                  key={x.i}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  onClick={() => setState({ dialog: { type: 'stream', row: x } })}
                  className="cursor-pointer border-b border-line transition-colors hover:bg-panel2"
                >
                  <td className="tnum px-4 py-2.5 text-faint">{x.i + 1}</td>
                  <td className="max-w-[320px] px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      {x.logo ? (
                        <img
                          src={x.logo}
                          alt=""
                          loading="lazy"
                          className="h-6 w-6 flex-none rounded object-contain"
                          onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
                        />
                      ) : (
                        <span className="h-6 w-6 flex-none" />
                      )}
                      <span className="truncate font-medium">
                        <Hl text={x.name} q={q} />
                      </span>
                    </div>
                  </td>
                  <td className="max-w-[200px] truncate px-4 py-2.5 text-muted">{x.group}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-2">
                      <Dot tone={ST[x.status].tone} />
                      <span className="font-medium">{ST[x.status].label}</span>
                    </span>
                    {x.status !== 'ok' && (
                      <div className="max-w-[260px] truncate text-[11.5px] text-muted">
                        {x.reason}
                      </div>
                    )}
                  </td>
                  <td className="tnum px-4 py-2.5 text-right text-muted">
                    {x.ms === '' ? '–' : `${x.ms} ms`}
                  </td>
                  <td className="tnum whitespace-nowrap px-4 py-2.5 text-right text-muted">
                    {[x.resolution, x.bitrate].filter(Boolean).join(' · ') || '–'}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {list.length > shown && (
            <div className="p-4 text-center">
              <Button size="sm" onClick={() => setShown(shown + PAGE * 3)}>
                Show more ({fmt(list.length - shown)} left)
              </Button>
            </div>
          )}
          {!list.length && (
            <div className="py-14 text-center text-muted">
              {res.running ? 'Results appear here as streams are checked…' : 'Nothing here.'}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

export function StreamDialog(): React.JSX.Element {
  const d = useStore((s) => s.dialog)
  const row = d?.type === 'stream' ? d.row : null
  const close = (): void => setState({ dialog: null })
  const facts: [string, React.ReactNode][] = row
    ? (
        [
          ['Status', `${ST[row.status].label}${row.reason ? ` — ${row.reason}` : ''}`],
          ['Group', row.group],
          ['HTTP code', row.code],
          ['Response', row.ms === '' ? '' : `${row.ms} ms`],
          ['Type', row.type],
          ['Resolution', row.resolution],
          ['Bitrate', row.bitrate],
          ['Codecs', row.codecs],
          ['Frame rate', row.fps],
          ['Variants', row.variants],
          ['Server', row.server],
          ['EPG id', row.tvg_id]
        ] as [string, React.ReactNode][]
      ).filter(([, v]) => v !== '' && v != null)
    : []
  return (
    <Modal open={!!row} onClose={close} width={640}>
      {row && (
        <>
          <ModalHeader title={row.name} sub={row.group} onClose={close} />
          <div className="space-y-4 overflow-auto px-6 py-5">
            <div className="grid grid-cols-2 gap-x-6">
              {facts.map(([k, v]) => (
                <div
                  key={k}
                  className={clsx(
                    'flex justify-between gap-3 border-b border-dashed border-line py-2 text-[13px]',
                    k === 'Status' && 'col-span-2'
                  )}
                >
                  <span className="text-muted">{k}</span>
                  <b className="truncate font-semibold">{v}</b>
                </div>
              ))}
            </div>
            <div>
              <div className="mb-1 text-[12px] text-muted">Stream URL</div>
              <div className="mono break-all rounded-xl bg-panel2 p-3 text-[12px]">{row.url}</div>
              {row.final_url && row.final_url !== row.url && (
                <div className="mono mt-2 break-all rounded-xl bg-panel2 p-3 text-[12px] text-muted">
                  → {row.final_url}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button icon={<Copy size={14} />} onClick={() => copy(row.url, 'Stream URL copied')}>
                Copy URL
              </Button>
            </div>
          </div>
        </>
      )}
    </Modal>
  )
}
