import { CircleAlert, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { Dialog } from 'radix-ui'
import { confirmStore, type Ask } from '../lib/confirm'
import { Button, Modal } from './ui'

/** Shows the question asked with ask(): one at a time, answered with a button, Enter or Esc. */
export function ConfirmHost(): React.JSX.Element {
  const cur = confirmStore.use((s) => s.cur)
  // keep the last question on screen while the dialog closes
  const [shown, setShown] = useState<Ask | null>(null)
  if (cur && cur !== shown) setShown(cur)
  const answer = (v: boolean): void => {
    if (!cur) return
    confirmStore.set({ cur: null })
    cur.resolve(v)
  }
  return (
    <Modal open={!!cur} onClose={() => answer(false)} width={440}>
      {shown && <Question key={shown.id} q={shown} onAnswer={answer} />}
    </Modal>
  )
}

function Question({ q, onAnswer }: { q: Ask; onAnswer: (v: boolean) => void }): React.JSX.Element {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const okRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // a question with a field starts there; a risky one on Cancel, so Enter does no harm
  useEffect(() => {
    const el = q.input ? inputRef.current : q.danger ? cancelRef.current : okRef.current
    requestAnimationFrame(() => el?.focus())
  }, [q])

  const ok = async (): Promise<void> => {
    if (q.input?.check) {
      setBusy(true)
      const e = await q.input.check(value)
      setBusy(false)
      if (e) {
        setError(e)
        setValue('')
        inputRef.current?.focus()
        return
      }
    }
    q.onValue?.(value)
    onAnswer(true)
  }
  const Icon = q.danger ? Trash2 : CircleAlert

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void ok()
      }}
      className="p-6"
    >
      <div className="flex gap-4">
        <span
          className={clsx(
            'grid h-10 w-10 flex-none place-items-center rounded-full',
            q.danger ? 'bg-bad/12 text-bad' : 'bg-[var(--surface-2)] text-muted'
          )}
        >
          {q.icon ?? <Icon size={18} />}
        </span>
        <div className="min-w-0 flex-1 pt-1.5">
          <Dialog.Title className="display text-[16px] font-semibold leading-snug">
            {q.title}
          </Dialog.Title>
          {q.body && (
            <Dialog.Description asChild>
              <div className="mt-1.5 text-[13px] leading-relaxed text-muted">{q.body}</div>
            </Dialog.Description>
          )}
          {q.input && (
            <label className="mt-4 block">
              <span className="mb-1.5 block text-[12px] font-medium text-muted">
                {q.input.label}
              </span>
              <input
                ref={inputRef}
                value={value}
                type={q.input.type ?? 'text'}
                inputMode={q.input.numeric ? 'numeric' : undefined}
                onChange={(e) => {
                  setValue(q.input!.numeric ? e.target.value.replace(/\D/g, '') : e.target.value)
                  setError('')
                }}
                aria-invalid={!!error}
                autoComplete="off"
                className={clsx(
                  'field h-10 w-full px-3 text-[14px] tracking-wider',
                  error && 'border-bad/60'
                )}
              />
              {error && <span className="mt-1 block text-[12px] text-bad">{error}</span>}
            </label>
          )}
        </div>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button ref={cancelRef} variant="secondary" onClick={() => onAnswer(false)}>
          {q.cancel ?? 'Cancel'}
        </Button>
        <Button
          ref={okRef}
          type="submit"
          variant={q.danger ? 'destructive' : 'primary'}
          disabled={busy || (!!q.input && !value)}
        >
          {q.confirm}
        </Button>
      </div>
    </form>
  )
}
