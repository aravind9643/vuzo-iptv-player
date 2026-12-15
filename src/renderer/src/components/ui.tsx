import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { Check as CheckIcon, ChevronDown, X } from 'lucide-react'
import clsx from 'clsx'
import {
  Checkbox,
  ContextMenu as CM,
  Dialog,
  DropdownMenu as DM,
  Select as SelectP,
  Switch as SwitchP,
  ToggleGroup
} from 'radix-ui'
import {
  memo,
  useContext,
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode
} from 'react'
import { LabelledBy } from './labelled'
import { spring } from '../lib/motion'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** danger: a quiet red action; destructive: the filled red button that confirms one */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'destructive' | 'glass'
  size?: 'sm' | 'md' | 'lg'
  icon?: ReactNode
  ref?: React.Ref<HTMLButtonElement>
}
/** The button. CSS-only press feedback: cheap enough for every toolbar. */
export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  className,
  children,
  type = 'button',
  ...p
}: BtnProps): React.JSX.Element {
  return (
    <button
      type={type}
      className={clsx(
        'press inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-[background-color,border-color,color,opacity,box-shadow] disabled:pointer-events-none disabled:opacity-45',
        size === 'sm' && 'h-8 px-3 text-[12.5px]',
        size === 'md' && 'h-10 px-4 text-[13.5px]',
        size === 'lg' && 'h-12 px-6 text-[14.5px] font-semibold',
        variant === 'primary' && 'grad-btn font-semibold hover:brightness-110',
        variant === 'secondary' &&
          'border border-line bg-[var(--surface-2)] hover:border-[var(--line-2)] hover:bg-[var(--surface-3)]',
        variant === 'ghost' && 'text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
        variant === 'danger' && 'text-muted hover:bg-bad/10 hover:text-bad',
        variant === 'destructive' &&
          'bg-[var(--color-bad)] font-semibold text-white hover:brightness-110 focus-visible:ring-2 focus-visible:ring-bad/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]',
        variant === 'glass' && 'bg-black/55 text-white hover:bg-black/70',
        className
      )}
      {...p}
    >
      {icon}
      {children}
    </button>
  )
}

export function IconButton({
  className,
  type = 'button',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
  return (
    <button
      type={type}
      className={clsx(
        'press grid h-9 w-9 flex-none place-items-center rounded-xl text-muted transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
        className
      )}
      {...p}
    />
  )
}

/** Segmented control with a sliding highlight (arrow keys move between options). */
export function Seg<T extends string>({
  value,
  onChange,
  options,
  full,
  size = 'md',
  label
}: {
  value: T
  onChange: (v: T) => void
  options: { v: T; label: ReactNode; title?: string; disabled?: boolean }[]
  full?: boolean
  size?: 'sm' | 'md'
  /** what the choice is about, for screen readers */
  label?: string
}): React.JSX.Element {
  const id = useId()
  const by = useContext(LabelledBy)
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      aria-label={label}
      aria-labelledby={label ? undefined : by}
      className={clsx(
        'relative inline-flex gap-0.5 rounded-xl border border-line bg-[var(--surface-2)] p-1',
        full && 'flex w-full'
      )}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.v}
          value={o.v}
          title={o.title}
          disabled={o.disabled}
          className={clsx(
            // struck through as well as faded: plainly not a choice right now
            'disabled:cursor-not-allowed disabled:line-through disabled:opacity-50 disabled:hover:text-muted',
            'relative z-0 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent-line)]',
            size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[13px]',
            full && 'flex-1',
            value === o.v ? 'text-[var(--text)]' : 'text-muted hover:text-[var(--text)]'
          )}
        >
          {value === o.v && (
            <motion.span
              layoutId={id}
              transition={spring}
              className="absolute inset-0 -z-10 rounded-lg bg-[var(--surface)] shadow-[var(--shadow-sm)] ring-1 ring-[var(--line-2)]"
            />
          )}
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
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
  const by = useContext(LabelledBy)
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-[13px]">
      <SwitchP.Root
        checked={checked}
        onCheckedChange={onChange}
        aria-labelledby={label ? undefined : by}
        className="group relative h-[24px] w-[42px] flex-none rounded-full outline-none ring-1 ring-[var(--line-2)] transition-[background-color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-[var(--accent-line)] data-[state=checked]:bg-[var(--accent)] data-[state=checked]:ring-transparent data-[state=unchecked]:bg-[var(--surface-3)]"
      >
        <SwitchP.Thumb className="block h-[18px] w-[18px] translate-x-[3px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,.35)] transition-[transform,width] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-active:w-[22px] data-[state=checked]:translate-x-[21px] group-active:data-[state=checked]:translate-x-[17px]" />
      </SwitchP.Root>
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
        'flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--surface-2)]',
        disabled && 'pointer-events-none opacity-40'
      )}
    >
      <Checkbox.Root
        checked={checked}
        disabled={disabled}
        onCheckedChange={(v) => onChange(v === true)}
        className="mt-0.5 grid h-[18px] w-[18px] flex-none place-items-center rounded-md border outline-none transition-[background-color,border-color] duration-150 focus-visible:ring-2 focus-visible:ring-[var(--accent-line)] data-[state=checked]:border-transparent data-[state=checked]:bg-[var(--accent)] data-[state=unchecked]:border-[var(--line-2)]"
      >
        <svg viewBox="0 0 24 24" className="h-3 w-3">
          <motion.path
            d="M5 12l5 5 9-10"
            fill="none"
            stroke="var(--on-accent)"
            strokeWidth={3.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          />
        </svg>
      </Checkbox.Root>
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
  tone: 'ok' | 'bad' | 'warn' | 'mute' | 'violet'
}): React.JSX.Element {
  const c = { ok: 'bg-ok', bad: 'bg-bad', warn: 'bg-warn', mute: 'bg-mute', violet: 'bg-violet' }[
    tone
  ]
  return (
    <span className="relative inline-flex h-2 w-2 flex-none">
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
        tone === 'accent' && 'text-accent bg-[var(--accent-soft)]',
        tone === 'mute' && 'bg-[var(--surface-2)] text-muted',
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

export function Kbd({
  children,
  className
}: {
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <kbd
      className={clsx(
        'inline-grid h-[20px] min-w-[20px] place-items-center rounded-md border border-[var(--line-2)] bg-[var(--surface-2)] px-1.5 font-sans text-[10.5px] font-semibold text-muted shadow-[0_1px_0_var(--line-2)]',
        className
      )}
    >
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

/**
 * Centered dialog with a spring entrance and a dimmed backdrop. Radix keeps focus inside it,
 * hands it back on close, and closes it on Escape or a click outside.
 */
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
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-[80] bg-black/65"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
            </Dialog.Overlay>
            <div className="pointer-events-none fixed inset-0 z-[80] grid place-items-center p-6">
              <Dialog.Content asChild forceMount aria-describedby={undefined}>
                <motion.div
                  initial={{ opacity: 0, y: 18, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.98 }}
                  transition={spring}
                  style={{ width: `min(${width}px, 96vw)` }}
                  className="pop pointer-events-auto relative flex max-h-[90vh] flex-col overflow-hidden rounded-2xl outline-none"
                >
                  {children}
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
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
        <Dialog.Title className="display text-[17px] font-semibold">{title}</Dialog.Title>
        {sub && <div className="truncate text-[12.5px] text-muted">{sub}</div>}
      </div>
      <IconButton onClick={onClose} title="Close (Esc)">
        <X size={16} />
      </IconButton>
    </div>
  )
}

/** An entry in a menu: an action, a line between groups, or a small heading. */
export type MenuItem =
  | {
      label: ReactNode
      icon?: ReactNode
      /** shortcut shown at the right */
      kbd?: string
      hint?: ReactNode
      danger?: boolean
      disabled?: boolean
      onSelect: () => void
    }
  | { heading: ReactNode }
  | 'sep'

const MENU =
  'menu z-[90] min-w-[200px] overflow-hidden rounded-xl border border-[var(--line-2)] bg-[var(--surface-2)] p-1 shadow-[var(--shadow-pop)] outline-none'
const ITEM =
  'group relative flex h-9 cursor-default select-none items-center gap-2.5 rounded-lg px-2.5 text-[13px] outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-40'

function menuItems(
  items: MenuItem[],
  P: { Item: typeof DM.Item; Separator: typeof DM.Separator; Label: typeof DM.Label }
): ReactNode {
  return items.map((it, i) =>
    it === 'sep' ? (
      <P.Separator key={i} className="mx-1 my-1 h-px bg-line" />
    ) : 'heading' in it ? (
      <P.Label key={i} className="eyebrow px-2.5 pb-1 pt-2 text-faint">
        {it.heading}
      </P.Label>
    ) : (
      <P.Item
        key={i}
        disabled={it.disabled}
        onSelect={it.onSelect}
        className={clsx(
          ITEM,
          it.danger
            ? 'text-bad data-[highlighted]:bg-bad/12'
            : 'data-[highlighted]:bg-[var(--surface-3)]'
        )}
      >
        {it.icon && (
          <span
            className={clsx(
              'grid w-4 flex-none place-items-center',
              it.danger ? '' : 'text-muted group-data-[highlighted]:text-[var(--text)]'
            )}
          >
            {it.icon}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{it.label}</span>
        {it.hint && <span className="text-[11.5px] text-faint">{it.hint}</span>}
        {it.kbd && <Kbd className="ml-2">{it.kbd}</Kbd>}
      </P.Item>
    )
  )
}

/** A button that opens a list of actions. */
export function Menu({
  trigger,
  items,
  align = 'end',
  side = 'bottom',
  onOpenChange
}: {
  trigger: ReactElement
  items: MenuItem[]
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'bottom' | 'left' | 'right'
  onOpenChange?: (open: boolean) => void
}): React.JSX.Element {
  return (
    <DM.Root modal={false} onOpenChange={onOpenChange}>
      <DM.Trigger asChild>{trigger}</DM.Trigger>
      <DM.Portal>
        <DM.Content align={align} side={side} sideOffset={6} collisionPadding={8} className={MENU}>
          {menuItems(items, DM)}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  )
}

/** Right-click actions for whatever it wraps (one element). */
export function ContextMenu({
  items,
  children
}: {
  items: MenuItem[]
  children: ReactElement
}): React.JSX.Element {
  return (
    <CM.Root modal={false}>
      <CM.Trigger asChild>{children}</CM.Trigger>
      <CM.Portal>
        <CM.Content collisionPadding={8} className={MENU}>
          {menuItems(items, CM as unknown as typeof DM)}
        </CM.Content>
      </CM.Portal>
    </CM.Root>
  )
}

/** A styled drop-down list: keyboard and type-ahead from Radix, our look. */
export function Select<T extends string>({
  value,
  onChange,
  options,
  icon,
  className,
  label
}: {
  value: T
  onChange: (v: T) => void
  options: { v: T; label: ReactNode; hint?: ReactNode }[]
  icon?: ReactNode
  className?: string
  /** read out for the closed control */
  label?: string
}): React.JSX.Element {
  return (
    <SelectP.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectP.Trigger
        aria-label={label}
        className={clsx(
          'field press inline-flex h-10 min-w-0 items-center gap-2 px-3 text-left text-[13px] outline-none data-[state=open]:border-[var(--accent-line)]',
          className
        )}
      >
        {icon && <span className="flex-none text-faint">{icon}</span>}
        <span className="min-w-0 flex-1 truncate">
          <SelectP.Value />
        </span>
        <SelectP.Icon className="flex-none text-faint transition-transform duration-200 [[data-state=open]_&]:rotate-180">
          <ChevronDown size={15} />
        </SelectP.Icon>
      </SelectP.Trigger>
      <SelectP.Portal>
        <SelectP.Content
          position="popper"
          sideOffset={6}
          collisionPadding={8}
          className={clsx(
            MENU,
            'max-h-[min(380px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)]'
          )}
        >
          <SelectP.Viewport>
            {options.map((o) => (
              <SelectP.Item
                key={o.v}
                value={o.v}
                className={clsx(ITEM, 'pr-8 data-[highlighted]:bg-[var(--surface-3)]')}
              >
                <SelectP.ItemText>{o.label}</SelectP.ItemText>
                {o.hint != null && (
                  <span className="tnum ml-auto text-[11.5px] text-faint">{o.hint}</span>
                )}
                <SelectP.ItemIndicator className="text-accent absolute right-2.5">
                  <CheckIcon size={14} />
                </SelectP.ItemIndicator>
              </SelectP.Item>
            ))}
          </SelectP.Viewport>
        </SelectP.Content>
      </SelectP.Portal>
    </SelectP.Root>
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

/**
 * An image that fades in once decoded and gets out of the way if it fails,
 * leaving whatever `fallback` is (or nothing).
 */
export const Img = memo(function Img({
  src,
  className,
  fallback,
  eager
}: {
  src?: string
  className?: string
  fallback?: ReactNode
  eager?: boolean
}): React.JSX.Element | null {
  const [state, setState] = useState<{ src?: string; bad: boolean }>({ src, bad: false })
  if (state.src !== src) setState({ src, bad: false })
  if (!src || (state.src === src && state.bad)) return <>{fallback ?? null}</>
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={(e) => e.currentTarget.setAttribute('data-loaded', '')}
      onError={() => setState({ src, bad: true })}
      className={clsx('fade-img', className)}
    />
  )
})

/** The heading block every page starts with. */
export function PageHeader({
  title,
  sub,
  icon,
  children
}: {
  title: ReactNode
  sub?: ReactNode
  icon?: ReactNode
  children?: ReactNode
}): React.JSX.Element {
  return (
    <div className="mb-7 flex flex-wrap items-end gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {icon && (
          <div className="grad-accent grid h-12 w-12 flex-none place-items-center rounded-2xl text-[var(--on-accent)]">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="display text-[28px] font-semibold leading-tight">{title}</h1>
          {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

/** A calm "nothing here yet" block. */
export function Empty({
  icon,
  title,
  text,
  children,
  className
}: {
  icon: ReactNode
  title: ReactNode
  text?: ReactNode
  children?: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <div className={clsx('fade-in grid place-items-center px-6 py-20 text-center', className)}>
      <div className="relative mb-5">
        <div className="text-accent grid h-16 w-16 place-items-center rounded-2xl border border-line bg-[var(--surface)] shadow-[var(--shadow)]">
          {icon}
        </div>
      </div>
      <div className="display text-[17px] font-semibold">{title}</div>
      {text && (
        <div className="mt-1.5 max-w-[400px] text-[13px] leading-relaxed text-muted">{text}</div>
      )}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  )
}
