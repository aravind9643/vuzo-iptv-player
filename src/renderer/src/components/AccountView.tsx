import { motion } from 'motion/react'
import { Copy, ListMusic, PlayCircle, Tv, ShieldCheck, ShieldX } from 'lucide-react'
import clsx from 'clsx'
import { clean, dateOnly, daysOf, junk, num, sval, why } from '../lib/format'
import { testXtreamStreams } from '../lib/actions'
import { openSource } from '../lib/player'
import { setState, useStore } from '../lib/store'
import { SavedBanner } from './BatchView'
import { CategoryPanel } from './Categories'
import { Button, CountUp, DaysPill, spring } from './ui'

const BIG = ['Live Channels', 'VOD', 'Series', 'Movies & Series']
const SKIP = new Set(['Status', 'Expiry', 'Max Connections', 'Active Connections', ...BIG])

export function AccountView(): React.JSX.Element | null {
  const r = useStore((s) => s.result)
  if (r?.type !== 'account') return null
  const x = r.acct
  const days = daysOf(x)
  const exp = sval(x, 'Expiry')
  const max = num(sval(x, 'Max Connections'))
  const act = num(sval(x, 'Active Connections'))
  const big = BIG.filter((k) => !junk(sval(x, k)))
  const facts = clean(x.summary).filter(([, k, v]) => !SKIP.has(k) && !junk(v))
  // a year is a full bar
  const life = days === null ? null : Math.max(0, Math.min(1, days / 365))

  return (
    <section className="mt-6 space-y-4">
      {r.saved && <SavedBanner time={r.saved.time} />}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
        className="glass relative overflow-hidden rounded-3xl p-6"
      >
        <div
          className={clsx(
            'absolute -left-20 -top-24 h-72 w-72 rounded-full blur-3xl',
            x.ok ? 'bg-ok/20' : 'bg-bad/20'
          )}
        />
        <div className="relative flex flex-wrap items-center gap-5">
          <motion.div
            initial={{ scale: 0.4, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 14 }}
            className={clsx(
              'grid h-16 w-16 place-items-center rounded-2xl',
              x.ok ? 'bg-ok/15 text-ok' : 'bg-bad/15 text-bad'
            )}
          >
            {x.ok ? <ShieldCheck size={32} /> : <ShieldX size={32} />}
          </motion.div>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-medium uppercase tracking-wider text-faint">
              {r.kind === 'xtream' ? 'Xtream account' : 'Stalker portal'}
            </div>
            <div className="text-[24px] font-semibold tracking-tight">
              {x.ok ? 'Working' : 'Not working'}
            </div>
            <div className="mono truncate text-[12.5px] text-muted">{x.url}</div>
            {!x.ok && <div className="mt-1 text-[13px] text-bad">{why(x)}</div>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Copy size={14} />}
              onClick={() =>
                setState({ dialog: { type: 'copy', list: [x], title: 'Copy account' } })
              }
            >
              Copy…
            </Button>
            {x.ok && (
              <Button variant="primary" icon={<Tv size={15} />} onClick={() => openSource(x.line)}>
                Watch
              </Button>
            )}
            {x.ok && (
              <Button
                icon={<ListMusic size={15} />}
                onClick={() => setState({ dialog: { type: 'playlist', acct: x } })}
              >
                Build playlist
              </Button>
            )}
            {x.ok && r.kind === 'xtream' && (
              <Button icon={<PlayCircle size={15} />} onClick={testXtreamStreams}>
                Test live streams
              </Button>
            )}
          </div>
        </div>

        {(exp !== undefined || max > 0) && (
          <div className="relative mt-6 grid gap-4 md:grid-cols-2">
            {!junk(exp) && (
              <Meter
                label="Expiry"
                value={life}
                tone={
                  days !== null && days < 7 ? 'bad' : days !== null && days < 30 ? 'warn' : 'ok'
                }
              >
                <span className="font-semibold">{dateOnly(exp)}</span> <DaysPill days={days} />
              </Meter>
            )}
            {max > 0 && (
              <Meter label="Connections in use" value={act / max} tone={act >= max ? 'bad' : 'ok'}>
                <span className="font-semibold">
                  {act} of {max}
                </span>
              </Meter>
            )}
          </div>
        )}
      </motion.div>

      {big.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {big.map((k, n) => (
            <motion.div
              key={k}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring, delay: 0.05 * n }}
              className="glass rounded-2xl px-4 py-3.5"
            >
              <div className="text-[12px] font-medium text-muted">{k === 'VOD' ? 'Movies' : k}</div>
              <CountUp
                value={num(sval(x, k))}
                className="block text-[26px] font-semibold tracking-tight"
              />
            </motion.div>
          ))}
        </div>
      )}

      {facts.length > 0 && (
        <div className="glass grid gap-x-8 rounded-2xl px-5 py-3 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map(([e, k, v]) => (
            <div
              key={k}
              className="flex justify-between gap-3 border-b border-dashed border-line py-2 text-[13px]"
            >
              <span className="text-muted">
                {e} {k}
              </span>
              <b className="truncate font-semibold" title={String(v)}>
                {String(v)}
              </b>
            </div>
          ))}
        </div>
      )}

      {x.categories && (
        <div className="glass rounded-2xl p-5">
          <CategoryPanel
            cats={x.categories}
            line={x.line}
            kind={x.kind}
            historyId={r.data.history ?? null}
          />
        </div>
      )}
    </section>
  )
}

function Meter({
  label,
  value,
  tone,
  children
}: {
  label: string
  value: number | null
  tone: 'ok' | 'warn' | 'bad'
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="rounded-2xl border border-line bg-panel2 px-4 py-3">
      <div className="mb-2 flex items-center justify-between text-[12.5px]">
        <span className="text-muted">{label}</span>
        <span>{children}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--line)]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.round((value ?? 0) * 100)}%` }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          className={clsx(
            'h-full rounded-full',
            tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : 'bg-bad'
          )}
        />
      </div>
    </div>
  )
}
