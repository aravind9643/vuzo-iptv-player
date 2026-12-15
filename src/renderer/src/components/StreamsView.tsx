import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  Info,
  Layers,
  Link2,
  ListVideo,
  MoreHorizontal,
  Play,
  X
} from 'lucide-react'
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import type { StreamRow, StreamStatus } from '../../../shared/types'
import { runStreams } from '../lib/actions'
import { fmt, termTest } from '../lib/format'
import { reasonText, ST } from '../lib/streams'
import { copy, getState, setState, toast, useStore } from '../lib/store'
import {
  Button,
  ContextMenu,
  Hl,
  IconButton,
  Menu,
  Modal,
  ModalHeader,
  Select,
  type MenuItem
} from './ui'
import { VideoPlayer } from './VideoPlayer'
import { useDebounced } from '../lib/hooks'

const ORDER: StreamStatus[] = ['ok', 'blocked', 'broken', 'dead', 'unknown']
const PAGE = 300
/** what each status means, for the tiles' tooltips */
const MEANS: Record<StreamStatus, string> = {
  ok: 'Answered with video',
  blocked: 'The server refused us (often needs the right player or a VPN)',
  broken: 'Answered, but not with a playable stream',
  dead: 'Gone, or nothing answered',
  unknown: 'Could not tell'
}

type Col = 'i' | 'name' | 'group' | 'status' | 'ms' | 'resolution'

/** A status drawn as its icon in its colour, so it reads without colour too. */
function StatusIcon({ s, size = 14 }: { s: StreamStatus; size?: number }): React.JSX.Element {
  const I = ST[s].icon
  return (
    <I
      size={size}
      strokeWidth={2.2}
      aria-hidden
      className="flex-none"
      style={{ color: ST[s].color }}
    />
  )
}

/** 0.525 → "0.5 s", 74.2 → "74 s", 190 → "3 min 10 s" */
const secs = (n: number): string =>
  n < 10
    ? `${Math.max(0.1, Math.round(n * 10) / 10)} s`
    : n < 120
      ? `${Math.round(n)} s`
      : `${Math.floor(n / 60)} min ${Math.round(n % 60)} s`

/** "a", "a or b", "a, b or c" */
const listOf = (xs: string[]): string =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`

const openRow = (row: StreamRow, play = false): void =>
  setState({ dialog: { type: 'stream', row, play } })

function rowActions(x: StreamRow): MenuItem[] {
  return [
    { label: 'Play preview', icon: <Play size={14} />, onSelect: () => openRow(x, true) },
    { label: 'Details', icon: <Info size={14} />, onSelect: () => openRow(x) },
    'sep',
    {
      label: 'Copy link',
      icon: <Link2 size={14} />,
      onSelect: () => copy(x.url, 'Link copied')
    },
    {
      label: 'Copy as playlist entry',
      icon: <Copy size={14} />,
      onSelect: () =>
        copy(
          `#EXTINF:-1 tvg-id="${x.tvg_id}" tvg-logo="${x.logo}" group-title="${x.group}",${x.name}\n${x.url}`,
          'Playlist entry copied'
        )
    }
  ]
}

export function StreamsView(): React.JSX.Element | null {
  const r = useStore((s) => s.result)
  const [filter, setFilter] = useState<'all' | StreamStatus>('all')
  const [group, setGroup] = useState('*')
  const q = useDebounced(useStore((s) => s.gq)).trim()
  const [sort, setSort] = useState<{ k: Col; d: number }>({ k: 'i', d: 1 })
  const [shown, setShown] = useState(PAGE)
  const res = r?.type === 'streams' ? r : null
  const rows = useMemo(() => res?.rows ?? [], [res])

  const counts = useMemo(() => {
    const c: Record<StreamStatus, number> = { ok: 0, blocked: 0, broken: 0, dead: 0, unknown: 0 }
    for (const x of rows) c[x.status]++
    return c
  }, [rows])
  const groups = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of rows) if (x.group) m.set(x.group, (m.get(x.group) ?? 0) + 1)
    return [...m].sort((a, b) => a[0].localeCompare(b[0]))
  }, [rows])
  const hasQuality = useMemo(() => rows.some((x) => x.resolution || x.bitrate), [rows])
  const list = useMemo(() => {
    const t = termTest(q)
    const l = rows.filter(
      (x) =>
        (filter === 'all' || x.status === filter) &&
        (group === '*' || x.group === group) &&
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
  const okPct = res.done ? counts.ok / res.done : 0
  const narrowed = filter !== 'all' || group !== '*' || !!q
  const exp = async (fmt: 'm3u' | 'csv', which: 'ok' | 'playable' | 'all'): Promise<void> => {
    if (!res.start.job && !res.history) return toast('Nothing to export', 'bad')
    const out = await window.api.streams.export({ id: res.start.job ?? res.history!, fmt, which })
    if (out.saved) toast(`Saved ${out.saved}`, 'ok')
    else if (out.error) toast(out.error, 'bad')
  }
  // this once only: the saved default stays as it is
  const checkAll = (): void => {
    if (getState().busy) return
    setState({ result: null, status: null })
    void runStreams(getState().text.trim(), { liveOnly: false })
  }
  const th = (k: Col, label: string, right = false): React.JSX.Element => (
    <th
      onClick={() => setSort({ k, d: sort.k === k ? -sort.d : 1 })}
      aria-sort={sort.k === k ? (sort.d < 0 ? 'descending' : 'ascending') : undefined}
      className={clsx(
        'sticky top-[60px] z-10 cursor-pointer select-none border-b border-line bg-[var(--panel-solid)] px-4 py-3 text-[12px] font-semibold transition-colors',
        right && 'text-right',
        sort.k === k ? 'text-[var(--accent-text)]' : 'text-faint hover:text-muted'
      )}
    >
      <span className={clsx('inline-flex items-center gap-1', right && 'flex-row-reverse')}>
        {label}
        <ChevronDown
          size={12}
          className={clsx(
            'transition-[transform,opacity] duration-200',
            sort.k === k ? 'opacity-100' : 'opacity-0',
            sort.k === k && sort.d < 0 && 'rotate-180'
          )}
        />
      </span>
    </th>
  )

  const present = ORDER.filter((s) => counts[s] > 0)
  const absent = ORDER.filter((s) => s !== 'ok' && !counts[s])
  const clear = (): void => {
    setFilter('all')
    setGroup('*')
    setState({ gq: '' })
  }

  return (
    <section className="mt-5 space-y-4">
      {/* summary: the headline is the answer, the chips are the filter */}
      <div className="glass rounded-2xl p-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="display text-[22px] font-semibold tracking-tight">
            {res.running ? (
              <>
                Checking… <span className="tnum">{fmt(res.done)}</span>
                <span className="text-muted"> of {fmt(res.total)}</span>
              </>
            ) : (
              <>
                <span className="tnum">{fmt(counts.ok)}</span> of{' '}
                <span className="tnum">{fmt(res.total)}</span> channels work
              </>
            )}
          </h2>
          <span className="tnum text-[12.5px] text-muted">
            {res.running
              ? `${Math.round(pct * 100)}%`
              : `${Math.round(okPct * 100)}% · checked in ${secs(res.seconds)}`}
            {res.start.groups ? ` · ${fmt(res.start.groups)} groups` : ''}
            {res.start.cut ? ` · first ${fmt(res.total)} only` : ''}
          </span>
        </div>

        {/* one bar, split by status */}
        <div
          className="mt-3 flex h-2 overflow-hidden rounded-full bg-[var(--surface-3)]"
          role="img"
          aria-label={present.map((s) => `${counts[s]} ${ST[s].label.toLowerCase()}`).join(', ')}
        >
          {ORDER.map((s) => (
            <motion.span
              key={s}
              className="h-full"
              style={{ background: ST[s].color }}
              initial={false}
              animate={{ width: `${res.total ? (100 * counts[s]) / res.total : 0}%` }}
              transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
            />
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {present.map((s) => {
            const on = filter === s
            return (
              <motion.button
                key={s}
                layout="position"
                whileTap={{ scale: 0.97 }}
                title={MEANS[s]}
                aria-pressed={on}
                onClick={() => setFilter(on ? 'all' : s)}
                className={clsx(
                  'inline-flex h-8 items-center gap-2 rounded-xl border px-3 text-[12.5px] transition-colors',
                  on
                    ? 'border-[var(--accent-line)] bg-[var(--accent-soft)]'
                    : 'border-line hover:border-[var(--line-2)] hover:bg-[var(--surface-2)]'
                )}
              >
                <StatusIcon s={s} />
                <span className="font-medium">{ST[s].label}</span>
                <span className="tnum text-muted">{fmt(counts[s])}</span>
                {on && <X size={12} className="-mr-1 text-muted" />}
              </motion.button>
            )
          })}
          {!res.running && absent.length > 0 && (
            <span className="ml-1 text-[12.5px] text-faint">
              No {listOf(absent.map((s) => ST[s].label.toLowerCase()))} links
            </span>
          )}
        </div>

        {!!res.start.skipped && !res.running && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-[12.5px]">
            <Layers size={15} className="text-muted" />
            <span className="min-w-0 flex-1 text-muted">
              <b className="font-semibold text-[var(--text)]">
                {fmt(res.start.skipped)} films and series
              </b>{' '}
              were skipped. Only live channels were checked.
            </span>
            <Button size="sm" onClick={checkAll}>
              Check them too
            </Button>
          </div>
        )}
      </div>

      {/* toolbar: stays in view while the list scrolls */}
      <div className="sticky top-0 z-20 -mx-2 flex min-h-[60px] flex-wrap items-center gap-2 bg-[var(--bg)] px-2 py-2.5">
        {groups.length > 1 && (
          <Select
            label="Group"
            value={group}
            onChange={setGroup}
            className="w-[220px]"
            options={[
              { v: '*', label: `All groups`, hint: groups.length },
              ...groups.map(([g, n]) => ({ v: g, label: g, hint: n }))
            ]}
          />
        )}
        <span className="flex items-center gap-2 px-1 text-[12.5px] text-muted">
          <span className="tnum">
            {narrowed
              ? `${fmt(list.length)} of ${fmt(rows.length)} channels`
              : `${fmt(rows.length)} channels`}
            {q && <> matching “{q}”</>}
          </span>
          {narrowed && (
            <button onClick={clear} className="text-accent font-medium hover:underline">
              Show all
            </button>
          )}
        </span>
        <div className="flex-1" />
        <Button
          icon={<Copy size={14} />}
          disabled={!list.length}
          title="Name and link of each channel in the list, one per line"
          onClick={() =>
            copy(
              list.map((x) => `${x.name}\t${x.url}`).join('\n'),
              `Copied ${fmt(list.length)} links`
            )
          }
        >
          Copy {fmt(list.length)} links
        </Button>
        <Menu
          trigger={
            <Button icon={<Download size={14} />} disabled={res.running}>
              Export
              <ChevronDown size={14} className="-mr-1 opacity-70" />
            </Button>
          }
          items={[
            { heading: 'Playlist (.m3u)' },
            {
              label: 'Working channels',
              hint: fmt(counts.ok),
              icon: <StatusIcon s="ok" />,
              disabled: !counts.ok,
              onSelect: () => void exp('m3u', 'ok')
            },
            {
              label: 'Working and blocked',
              hint: fmt(counts.ok + counts.blocked),
              icon: <StatusIcon s="blocked" />,
              disabled: !counts.ok && !counts.blocked,
              onSelect: () => void exp('m3u', 'playable')
            },
            {
              label: 'Every channel',
              hint: fmt(rows.length),
              icon: <ListVideo size={14} />,
              onSelect: () => void exp('m3u', 'all')
            },
            'sep',
            {
              label: 'Report for Excel (.csv)',
              icon: <FileSpreadsheet size={14} />,
              onSelect: () => void exp('csv', 'all')
            }
          ]}
        />
      </div>

      <div className="glass overflow-clip rounded-2xl">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              {th('i', '#')}
              {th('name', 'Channel')}
              {th('group', 'Group')}
              {th('status', 'Status')}
              {th('ms', 'Response', true)}
              {hasQuality && th('resolution', 'Quality', true)}
              <th className="sticky top-[60px] z-10 w-[112px] border-b border-line bg-[var(--panel-solid)]" />
            </tr>
          </thead>
          <tbody>
            {list.slice(0, shown).map((x) => (
              <ContextMenu key={x.i} items={rowActions(x)}>
                <motion.tr
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  onClick={() => openRow(x)}
                  className="group cursor-pointer border-b border-line transition-colors last:border-b-0 hover:bg-panel2 data-[state=open]:bg-panel2"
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
                      <StatusIcon s={x.status} />
                      <span className="font-medium">{ST[x.status].label}</span>
                      {x.status !== 'ok' && x.reason && (
                        <span className="max-w-[240px] truncate text-[12px] text-muted">
                          · {reasonText(x.reason)}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="tnum px-4 py-2.5 text-right text-muted">
                    {x.ms === '' ? '' : `${x.ms} ms`}
                  </td>
                  {hasQuality && (
                    <td className="tnum whitespace-nowrap px-4 py-2.5 text-right text-muted">
                      {[x.resolution, x.bitrate].filter(Boolean).join(' · ')}
                    </td>
                  )}
                  <td className="px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 group-data-[state=open]:opacity-100">
                      <IconButton
                        title="Play preview"
                        onClick={() => openRow(x, true)}
                        className="hover:text-accent h-8 w-8"
                      >
                        <Play size={14} />
                      </IconButton>
                      <IconButton
                        title="Copy link"
                        onClick={() => copy(x.url, 'Link copied')}
                        className="h-8 w-8"
                      >
                        <Link2 size={14} />
                      </IconButton>
                      <Menu
                        items={rowActions(x)}
                        trigger={
                          <IconButton title="More" className="h-8 w-8">
                            <MoreHorizontal size={15} />
                          </IconButton>
                        }
                      />
                    </div>
                  </td>
                </motion.tr>
              </ContextMenu>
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
    </section>
  )
}

export function StreamDialog(): React.JSX.Element {
  const d = useStore((s) => s.dialog)
  const row = d?.type === 'stream' ? d.row : null
  const close = (): void => setState({ dialog: null })
  return (
    <Modal open={!!row} onClose={close} width={720}>
      {row && (
        <StreamDetails
          key={row.i}
          row={row}
          play={d?.type === 'stream' && !!d.play}
          onClose={close}
        />
      )}
    </Modal>
  )
}

function StreamDetails({
  row,
  play,
  onClose
}: {
  row: StreamRow
  play: boolean
  onClose: () => void
}): React.JSX.Element {
  const [playing, setPlaying] = useState(play)
  const facts = (
    [
      ['Status', `${ST[row.status].label}${row.reason ? ` · ${reasonText(row.reason)}` : ''}`],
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
  return (
    <>
      <ModalHeader
        title={
          <span className="flex items-center gap-2.5">
            <StatusIcon s={row.status} size={17} />
            <span className="truncate">{row.name}</span>
          </span>
        }
        sub={row.group}
        onClose={onClose}
      />
      <div className="space-y-4 overflow-auto px-6 py-5">
        {/* a quick look: does it really play? */}
        <div className="relative aspect-video overflow-hidden rounded-2xl bg-black ring-1 ring-line">
          <AnimatePresence mode="wait" initial={false}>
            {playing ? (
              <motion.div
                key="v"
                className="absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <VideoPlayer compact live url={row.url} title={row.name} logo={row.logo} />
              </motion.div>
            ) : (
              <motion.button
                key="p"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setPlaying(true)}
                className="group absolute inset-0 grid place-items-center"
              >
                <span className="relative flex flex-col items-center gap-3">
                  <motion.span
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.95 }}
                    className="grad-btn grid h-16 w-16 place-items-center rounded-full"
                  >
                    <Play size={24} fill="currentColor" className="ml-1" />
                  </motion.span>
                  <span className="text-[13px] font-medium text-white/80">Play preview</span>
                </span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>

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
          <div className="mb-1 text-[12px] text-muted">Stream link</div>
          <div className="mono break-all rounded-xl bg-panel2 p-3 text-[12px]">{row.url}</div>
          {row.final_url && row.final_url !== row.url && (
            <div className="mono mt-2 break-all rounded-xl bg-panel2 p-3 text-[12px] text-muted">
              → {row.final_url}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button icon={<Link2 size={14} />} onClick={() => copy(row.url, 'Link copied')}>
            Copy link
          </Button>
        </div>
      </div>
    </>
  )
}
