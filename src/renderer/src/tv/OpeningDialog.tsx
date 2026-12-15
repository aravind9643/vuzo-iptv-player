import clsx from 'clsx'
import { AlertTriangle, Check, Minus, RefreshCw, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { LoadStep } from '../../../shared/types'
import { spring } from '../lib/motion'
import { cancelOpening, dismissOpening, openSource, player, usePlayer } from '../lib/player'
import { describeSource, KIND_ICON, kindLabel } from './kinds'

/** First steps shown before the loader reports any (so the list never starts empty). */
const GUESS: Record<'m3u' | 'xtream' | 'stalker', string[]> = {
  m3u: ['Downloading the playlist', 'Finding channels', 'Sorting live TV, films and series'],
  xtream: ['Signing in', 'Live channels', 'Films', 'Series'],
  stalker: ['Signing in to the portal', 'Channels and categories']
}

/** Adding a playlist: a popup with each step and how far it got. It can carry on in the background. */
export function OpeningDialog(): React.JSX.Element {
  const o = usePlayer((s) => (s.opening?.popup ? s.opening : null))
  return <AnimatePresence>{o && <Popup key={o.source} />}</AnimatePresence>
}

function Popup(): React.JSX.Element {
  const o = usePlayer((s) => s.opening)
  // the store's opening is cleared on success: while the popup animates out, show it finished
  const [last, setLast] = useState(o!)
  if (o && o !== last) setLast(o)
  const done = !o && !last.error
  const cur = o ?? {
    ...last,
    progress: {
      pct: 100,
      steps: (last.progress?.steps ?? []).map((s) =>
        s.state === 'fail' ? s : { ...s, state: 'done' as const }
      )
    }
  }
  const { kind, name } = describeSource(cur.source, cur.title)
  const I = KIND_ICON[kind]
  const steps: LoadStep[] = cur.progress?.steps.length
    ? cur.progress.steps
    : GUESS[kind].map((label, i) => ({ label, state: i ? 'wait' : 'run' }) as LoadStep)
  const pct = cur.progress?.pct ?? 0
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    if (cur.error) return
    const t = setInterval(() => setSecs(Math.floor((Date.now() - cur.at) / 1000)), 1000)
    return () => clearInterval(t)
  }, [cur.at, cur.error])
  const hide = (): void => {
    const now = player.get().opening
    if (now) player.set({ opening: { ...now, popup: false } })
  }
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        if (player.get().opening?.error) dismissOpening()
        else hide()
      }
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [])

  return (
    <motion.div
      className="fixed inset-0 z-[85] grid place-items-center bg-black/60"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        role="dialog"
        aria-label={`${cur.reload ? 'Reloading' : 'Adding'} ${name}`}
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={spring}
        className="pop w-[520px] max-w-[92vw] overflow-hidden rounded-[22px]"
      >
        <div className="flex items-start gap-3.5 px-6 pb-1 pt-6">
          <span
            className={clsx(
              'grid h-11 w-11 flex-none place-items-center rounded-xl',
              cur.error ? 'bg-bad/10 text-bad' : 'grad-accent text-[var(--on-accent)]'
            )}
          >
            {cur.error ? <AlertTriangle size={19} /> : <I size={19} />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="display truncate text-[19px] font-semibold">
              {cur.error
                ? `Could not ${cur.reload ? 'reload' : 'add'} the playlist`
                : `${cur.reload ? 'Reloading' : 'Adding'} ${name}`}
            </h2>
            <p className="truncate text-[12.5px] text-faint">
              {kindLabel(kind)}
              {cur.error ? ` · ${name}` : ''}
            </p>
          </div>
          {!cur.error && (
            <button
              onClick={hide}
              title="Hide (keeps loading)"
              className="grid h-8 w-8 flex-none place-items-center rounded-lg text-faint hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <X size={17} />
            </button>
          )}
        </div>

        {/* overall progress */}
        <div className="px-6 pt-5">
          <div className="flex items-baseline justify-between">
            <span className="display tnum text-[30px] font-bold leading-none">
              {cur.error ? '—' : `${pct}%`}
            </span>
            <span className="tnum text-[12px] text-faint">
              {cur.error ? 'stopped' : done ? 'done' : secs < 1 ? 'starting…' : `${secs} s`}
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-3)]">
            <motion.div
              className={clsx('h-full rounded-full', cur.error ? 'bg-bad' : 'grad-accent')}
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(cur.error ? 100 : 3, pct)}%` }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            />
          </div>
        </div>

        {/* steps */}
        <ol className="mt-5 space-y-0.5 px-4">
          {steps.map((st, i) => (
            <li
              key={i}
              className={clsx(
                'flex items-center gap-3 rounded-xl px-2 py-2 transition-colors',
                st.state === 'run' && 'bg-[var(--surface-2)]'
              )}
            >
              <StepIcon state={st.state} />
              <span
                className={clsx(
                  'min-w-0 flex-1 truncate text-[13px]',
                  st.state === 'wait' ? 'text-faint' : 'font-medium'
                )}
              >
                {st.label}
              </span>
              {st.detail && (
                <span
                  className={clsx(
                    'tnum max-w-[55%] truncate text-right text-[12px]',
                    st.state === 'fail' ? 'text-bad' : 'text-muted'
                  )}
                  title={st.detail}
                >
                  {st.detail}
                </span>
              )}
            </li>
          ))}
        </ol>

        {cur.error && !steps.some((st) => st.state === 'fail' && st.detail === cur.error) && (
          <p className="mx-6 mt-3 break-words rounded-xl bg-bad/10 px-3.5 py-2.5 text-[12.5px] leading-snug text-bad ring-1 ring-bad/25">
            {cur.error}
          </p>
        )}

        <div className="mt-5 flex items-center gap-2 border-t border-line px-6 py-4">
          <span className="min-w-0 flex-1 truncate text-[12px] text-faint">
            {cur.error
              ? 'Check the address, then try again.'
              : secs > 8
                ? 'Large playlists can take a minute.'
                : ''}
          </span>
          {cur.error ? (
            <>
              <button
                onClick={dismissOpening}
                className="h-10 rounded-xl px-4 text-[13px] font-medium text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                Close
              </button>
              <button
                onClick={() => void openSource(cur.source, false, cur.title, true)}
                className="press grad-btn inline-flex h-10 items-center gap-2 rounded-xl px-5 text-[13px] font-semibold"
              >
                <RefreshCw size={14} /> Try again
              </button>
            </>
          ) : (
            <>
              <button
                onClick={cancelOpening}
                className="h-10 rounded-xl px-4 text-[13px] font-medium text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                Cancel
              </button>
              <button
                onClick={hide}
                className="h-10 rounded-xl border border-line bg-[var(--surface-2)] px-4 text-[13px] font-semibold hover:border-[var(--line-2)]"
              >
                Continue in background
              </button>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

function StepIcon({ state }: { state: LoadStep['state'] }): React.JSX.Element {
  return (
    <span
      className={clsx(
        'grid h-6 w-6 flex-none place-items-center rounded-full',
        state === 'done' && 'bg-emerald-400/15 text-emerald-400',
        state === 'run' && 'text-accent bg-[var(--accent-soft)]',
        state === 'fail' && 'bg-bad/15 text-bad',
        state === 'wait' && 'bg-[var(--surface-3)] text-faint'
      )}
    >
      {state === 'done' ? (
        <Check size={13} strokeWidth={3} />
      ) : state === 'run' ? (
        <RefreshCw size={12} className="animate-spin" />
      ) : state === 'fail' ? (
        <X size={13} strokeWidth={3} />
      ) : (
        <Minus size={12} />
      )}
    </span>
  )
}
