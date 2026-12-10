import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { X } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

export const spring = { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 } as const

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  icon?: ReactNode
}
export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  className,
  children,
  ...p
}: BtnProps): React.JSX.Element {
  return (
    <motion.button
      whileHover={p.disabled ? undefined : { y: -1 }}
      whileTap={p.disabled ? undefined : { scale: 0.97 }}
      transition={spring}
      className={clsx(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-colors disabled:cursor-default disabled:opacity-50',
        size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-10 px-4 text-[13.5px]',
        variant === 'primary' && 'grad-btn font-semibold',
        variant === 'secondary' &&
          'border border-line bg-panel2 hover:border-[var(--line-2)] hover:bg-[var(--line)]',
        variant === 'ghost' && 'text-muted hover:bg-panel2 hover:text-[var(--text)]',
        variant === 'danger' && 'text-muted hover:bg-bad/10 hover:text-bad',
        className
      )}
      {...(p as object)}
    >
      {icon}
      {children}
    </motion.button>
  )
}

export function IconButton({
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
  return (
    <button
      className={clsx(
        'grid h-9 w-9 place-items-center rounded-xl text-muted transition-colors hover:bg-panel2 hover:text-[var(--text)]',
        className
      )}
      {...p}
    />
  )
}

/** Segmented control with a sliding highlight. */
export function Seg<T extends string>({
  value,
  onChange,
  options,
  full,
  size = 'md'
}: {
  value: T
  onChange: (v: T) => void
  options: { v: T; label: ReactNode; title?: string }[]
  full?: boolean
  size?: 'sm' | 'md'
}): React.JSX.Element {
  const id = useId()
  return (
    <div
      className={clsx(
        'relative inline-flex gap-0.5 rounded-xl border border-line bg-panel2 p-1',
        full && 'flex w-full'
      )}
    >
      {options.map((o) => (
        <button
          key={o.v}
          title={o.title}
          onClick={() => onChange(o.v)}
          className={clsx(
            'relative z-0 whitespace-nowrap rounded-lg font-medium transition-colors',
            size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[13px]',
            full && 'flex-1',
            value === o.v ? 'text-[var(--text)]' : 'text-muted hover:text-[var(--text)]'
          )}
        >
          {value === o.v && (
            <motion.span
              layoutId={id}
              transition={spring}
              className="absolute inset-0 -z-10 rounded-lg bg-[var(--panel-solid)] shadow-[0_1px_3px_rgba(0,0,0,.25)] ring-1 ring-[var(--line)]"
            />
          )}
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Switch({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label?: ReactNode
}): React.JSX.Element {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-[13px]">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx(
          'relative h-[22px] w-[38px] rounded-full transition-colors',
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--line-2)]'
        )}
      >
        <motion.span
          layout
          transition={spring}
          className={clsx(
            'absolute top-[3px] h-4 w-4 rounded-full bg-white shadow',
            checked ? 'right-[3px]' : 'left-[3px]'
          )}
        />
      </button>
      {label}
    </label>
  )
}

export function Check({
  checked,
  onChange,
  label,
  sub,
  disabled
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  sub?: ReactNode
  disabled?: boolean
}): React.JSX.Element {
  return (
    <label
      className={clsx(
        'flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-panel2',
        disabled && 'pointer-events-none opacity-40'
      )}
    >
      <span
        className={clsx(
          'mt-0.5 grid h-[18px] w-[18px] flex-none place-items-center rounded-md border transition-all',
          checked ? 'border-transparent bg-[var(--accent)]' : 'border-[var(--line-2)]'
        )}
      >
        <motion.svg
          viewBox="0 0 24 24"
          className="h-3 w-3"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
        >
          <motion.path
            d="M5 12l5 5 9-10"
            fill="none"
            stroke="white"
            strokeWidth={3.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{ pathLength: checked ? 1 : 0 }}
          />
        </motion.svg>
      </span>
      <input
        type="checkbox"
        className="hidden"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium">{label}</span>
        {sub && <span className="block text-[11.5px] text-muted">{sub}</span>}
      </span>
    </label>
  )
}

export function Dot({
  tone
}: {
  tone: 'ok' | 'bad' | 'warn' | 'mute' | 'orange'
}): React.JSX.Element {
  const c = { ok: 'bg-ok', bad: 'bg-bad', warn: 'bg-warn', mute: 'bg-mute', orange: 'bg-orange' }[
    tone
  ]
  return (
    <span className="relative inline-flex h-2 w-2 flex-none">
      {tone === 'ok' && (
        <span className={clsx('absolute inset-0 animate-ping rounded-full opacity-40', c)} />
      )}
      <span className={clsx('relative h-2 w-2 rounded-full', c)} />
    </span>
  )
}

export function Pill({
  tone = 'accent',
  children,
  className
}: {
  tone?: 'ok' | 'bad' | 'warn' | 'accent' | 'mute'
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold',
        tone === 'ok' && 'bg-ok/12 text-ok',
        tone === 'bad' && 'bg-bad/12 text-bad',
        tone === 'warn' && 'bg-warn/14 text-warn',
        tone === 'accent' && 'bg-[var(--accent-soft)] text-[var(--accent)]',
        tone === 'mute' && 'bg-panel2 text-muted',
        className
      )}
    >
      {children}
    </span>
  )
}

export function DaysPill({ days }: { days: number | null }): React.JSX.Element | null {
  if (days === null) return null
  return (
    <Pill tone={days < 7 ? 'bad' : days < 30 ? 'warn' : 'ok'}>
      {days < 0 ? 'expired' : `${days}d left`}
    </Pill>
  )
}

export function Spinner({ className }: { className?: string }): React.JSX.Element {
  return (
    <span
      className={clsx(
        'inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--line-2)] border-t-[var(--accent)]',
        className
      )}
    />
  )
}

export function Kbd({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <kbd className="mono rounded-md border border-current px-1.5 text-[10.5px] opacity-60">
      {children}
    </kbd>
  )
}

/** A number that counts to its new value. */
export function CountUp({
  value,
  className
}: {
  value: number
  className?: string
}): React.JSX.Element {
  const mv = useMotionValue(value)
  const text = useTransform(mv, (v) => Math.round(v).toLocaleString())
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] })
    return () => c.stop()
  }, [value, mv])
  return <motion.span className={clsx('tnum', className)}>{text}</motion.span>
}

/** Ring chart with animated segments. */
export function Donut({
  parts,
  size = 140,
  stroke = 10,
  children
}: {
  parts: { value: number; color: string }[]
  size?: number
  stroke?: number
  children?: ReactNode
}): React.JSX.Element {
  const total = Math.max(
    1,
    parts.reduce((a, p) => a + p.value, 0)
  )
  const r = (size - stroke) / 2
  const C = 2 * Math.PI * r
  const lens = parts.map((p) => (C * p.value) / total)
  const offs = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b, 0))
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--line)"
          strokeWidth={stroke}
        />
        {parts.map((p, i) => {
          const len = lens[i]
          const off = offs[i]
          return (
            <motion.circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={p.color}
              strokeWidth={stroke}
              strokeLinecap={len > 2 ? 'round' : 'butt'}
              initial={false}
              animate={{
                strokeDasharray: `${Math.max(0, len - (len > 2 ? 2 : 0))} ${C}`,
                strokeDashoffset: -off
              }}
              transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
            />
          )
        })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">{children}</div>
    </div>
  )
}

/** Centered dialog with a spring entrance and a blurred backdrop. */
export function Modal({
  open,
  onClose,
  children,
  width = 980
}: {
  open: boolean
  onClose: () => void
  children: ReactNode
  width?: number
}): React.JSX.Element {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="absolute inset-0 bg-black/55 backdrop-blur-[3px]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={spring}
            style={{ width: `min(${width}px, 96vw)` }}
            className="solid relative flex max-h-[90vh] flex-col overflow-hidden rounded-2xl shadow-[0_30px_80px_-20px_rgba(0,0,0,.7)]"
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function ModalHeader({
  title,
  sub,
  onClose
}: {
  title: ReactNode
  sub?: ReactNode
  onClose: () => void
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-3 border-b border-line px-6 py-4">
      <div className="min-w-0 flex-1">
        <div className="text-[16px] font-semibold">{title}</div>
        {sub && <div className="truncate text-[12.5px] text-muted">{sub}</div>}
      </div>
      <IconButton onClick={onClose} title="Close (Esc)">
        <X size={16} />
      </IconButton>
    </div>
  )
}

/** Text with the first matching term highlighted. */
export function Hl({ text, q }: { text: string; q: string }): React.JSX.Element {
  const term = q
    .split(',')
    .map((s) => s.trim())
    .find((s) => s && !s.startsWith('-'))
    ?.toLowerCase()
  const i = term ? text.toLowerCase().indexOf(term) : -1
  if (!term || i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  )
}

export function useDebounced<T>(value: T, ms = 150): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}
