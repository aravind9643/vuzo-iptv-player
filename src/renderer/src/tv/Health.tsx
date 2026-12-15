import clsx from 'clsx'
import { Activity, Eye, EyeOff, Square } from 'lucide-react'
import type { PItem } from '../../../shared/types'
import {
  checkChannels,
  type Health,
  healthLabel,
  isOff,
  setHideOff,
  stopCheck,
  useHealth,
  useHealthCounts
} from '../lib/health'
import { usePlayer } from '../lib/player'

/** A small coloured dot: working, may not play, offline. Nothing when unknown. */
export function HealthDot({
  h,
  className
}: {
  h?: Health
  className?: string
}): React.JSX.Element | null {
  if (!h) return null
  return (
    <span
      title={healthLabel(h)}
      className={clsx(
        'block h-2.5 w-2.5 rounded-full ring-2 ring-[var(--bg)]',
        h.s === 'ok' ? 'bg-emerald-400' : isOff(h) ? 'bg-rose-500' : 'bg-amber-400',
        className
      )}
    />
  )
}

/** While channels are being checked: a progress bar under the channel list's title. */
export function HealthProgress(): React.JSX.Element | null {
  const job = useHealth((s) => s.job)
  if (!job) return null
  const pct = job.total ? (100 * job.done) / job.total : 0
  return (
    <div className="flex h-10 flex-none items-center gap-3 border-b border-line px-4">
      <div className="min-w-0 flex-1">
        <div className="tnum flex justify-between text-[11.5px] text-muted">
          <span className="truncate">Checking {job.label.toLowerCase()}</span>
          <span>
            {job.done.toLocaleString()} / {job.total.toLocaleString()}
          </span>
        </div>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--surface-3)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <button
        title="Stop checking"
        onClick={stopCheck}
        className="press grid h-7 w-7 flex-none place-items-center rounded-lg text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
      >
        <Square size={12} fill="currentColor" />
      </button>
    </div>
  )
}

const ICON_BTN =
  'press grid h-7 w-7 flex-none place-items-center rounded-lg text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-40'

/** In the channel list's title: working and offline counts, hide offline, check these channels. */
export function HealthButtons({
  items,
  label
}: {
  items: PItem[]
  label: string
}): React.JSX.Element | null {
  const job = useHealth((s) => s.job)
  const hideOff = useHealth((s) => s.hideOff)
  const kind = usePlayer((s) => s.lib?.kind)
  const c = useHealthCounts()
  if (kind === 'stalker') return null
  const any = c.ok + c.off + c.iffy > 0
  return (
    <>
      {any && (
        <span
          className="tnum inline-flex items-center gap-2 px-1 text-[11.5px] text-muted"
          title={`${c.ok.toLocaleString()} working, ${c.off.toLocaleString()} offline in this playlist`}
        >
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {c.ok.toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            {c.off.toLocaleString()}
          </span>
        </span>
      )}
      {any && (
        <button
          onClick={() => setHideOff(!hideOff)}
          data-tip={hideOff ? 'Show offline channels' : 'Hide offline channels'}
          aria-label={hideOff ? 'Show offline channels' : 'Hide offline channels'}
          className={clsx(ICON_BTN, hideOff && 'text-accent bg-[var(--accent-soft)]')}
        >
          {hideOff ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
      )}
      {!job && (
        <button
          onClick={() => void checkChannels(items, label)}
          disabled={!items.length}
          data-tip={`Check which of these ${items.length.toLocaleString()} channels work`}
          aria-label="Check which channels work"
          className={ICON_BTN}
        >
          <Activity size={14} />
        </button>
      )}
    </>
  )
}

/** On the open playlist's card: how many channels work, or how far a check has got. */
export function PlaylistHealthStat(): React.JSX.Element | null {
  const job = useHealth((s) => s.job)
  const c = useHealthCounts()
  if (job)
    return (
      <div>
        <div className="tnum text-[13px] font-medium leading-[25px]">
          {Math.round((100 * job.done) / Math.max(1, job.total))}%
        </div>
        <div className="text-faint">checking</div>
      </div>
    )
  const checked = c.ok + c.off + c.iffy
  if (!checked) return null
  return (
    <div title={`${c.off.toLocaleString()} offline, ${c.iffy.toLocaleString()} uncertain`}>
      <div className="tnum text-[13px] font-medium leading-[25px]">
        <span className="text-emerald-400">{c.ok.toLocaleString()}</span>
        <span className="text-faint"> / {checked.toLocaleString()}</span>
      </div>
      <div className="text-faint">channels working</div>
    </div>
  )
}
