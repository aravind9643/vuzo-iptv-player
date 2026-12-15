import { CircleCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ask } from '../../lib/confirm'
import { usePlayer } from '../../lib/player'
import { hashPin, setSettings, settings, useSettings } from '../../lib/settings'
import { toast } from '../../lib/store'
import { Button } from '../ui'
import { Section, Row, TextSetting } from './parts'
import { type Flash } from './find'

function useLockPreview(words: string): { title: string; groups: string[] } | null {
  const lib = usePlayer((x) => x.lib)
  return useMemo(() => {
    if (!lib) return null
    const ws = words
      .split(',')
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean)
    const all = new Set<string>()
    for (const sec of Object.values(lib.sections)) for (const g of sec?.groups ?? []) all.add(g)
    return {
      title: lib.title,
      groups: [...all].filter((g) => ws.some((w) => g.toLowerCase().includes(w)))
    }
  }, [lib, words])
}

export function LockSection({ flash, flashKey }: Flash): React.JSX.Element {
  const s = useSettings((x) => x)
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [tried, setTried] = useState(false)
  // a PIN being changed: the current one was already asked for
  const [changing, setChanging] = useState(false)
  const preview = useLockPreview(s.lockWords)
  const on = !!s.pinHash
  const pinProblem =
    pin.length < 4 ? 'Use at least 4 digits' : pin !== pin2 ? 'The two PINs aren’t the same' : ''

  const askPin = (title: string, body: string, confirm: string): Promise<boolean> =>
    ask({
      title,
      body,
      confirm,
      input: {
        label: 'Current PIN',
        type: 'password',
        numeric: true,
        check: async (v) =>
          (await hashPin(v)) === settings.get().pinHash ? '' : 'That PIN isn’t right'
      }
    })
  const savePin = async (): Promise<void> => {
    if (pinProblem) return setTried(true)
    setSettings({ pinHash: await hashPin(pin) })
    settings.set({ unlocked: false })
    toast(changing ? 'PIN changed' : 'Parental lock is on', 'ok')
    setPin('')
    setPin2('')
    setTried(false)
    setChanging(false)
  }

  return (
    <Section id="lock" title="Parental lock" sub="Hide categories until a PIN is entered">
      {on && !changing ? (
        <Row
          label={
            <span className="inline-flex items-center gap-1.5">
              <CircleCheck size={15} className="text-ok" /> The lock is on
            </span>
          }
          sub="Locked categories are hidden from lists, search and the guide until the PIN is entered"
          find="pin parental"
        >
          <Button
            size="sm"
            onClick={async () => {
              if (await askPin('Change the PIN', 'Enter the current PIN first.', 'Continue'))
                setChanging(true)
            }}
          >
            Change PIN
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
              if (
                await askPin(
                  'Turn off the parental lock?',
                  'Enter the PIN to turn it off. Locked categories will show for everyone.',
                  'Turn off'
                )
              ) {
                setSettings({ pinHash: '' })
                toast('Parental lock is off', 'ok')
              }
            }}
          >
            Turn off
          </Button>
        </Row>
      ) : (
        <Row
          label={changing ? 'Choose a new PIN' : 'Choose a PIN'}
          sub="At least 4 digits. You’ll need it to see locked categories or turn the lock off."
          find="pin parental"
          stack
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void savePin()
            }}
            className="flex flex-wrap items-end gap-3"
          >
            {(
              [
                ['PIN', pin, setPin],
                ['Repeat the PIN', pin2, setPin2]
              ] as const
            ).map(([label, v, setV]) => (
              <label key={label} className="block">
                <span className="mb-1.5 block text-[12px] font-medium text-muted">{label}</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  value={v}
                  onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  className="field h-9 w-[150px] px-3 text-[14px] tracking-widest"
                />
              </label>
            ))}
            <Button type="submit" size="sm" variant="primary" className="h-9">
              {changing ? 'Save PIN' : 'Turn on'}
            </Button>
            {changing && (
              <Button size="sm" variant="ghost" className="h-9" onClick={() => setChanging(false)}>
                Cancel
              </Button>
            )}
          </form>
          {(tried || (!!pin2 && pin2.length >= pin.length)) && pinProblem && (
            <div className="-mt-1 text-[12px] text-bad">{pinProblem}</div>
          )}
        </Row>
      )}
      <Row
        label="Hide categories whose name contains"
        find="words adult lock"
        saved={flashKey === 'words'}
        stack
        sub={
          preview
            ? preview.groups.length
              ? `In “${preview.title}” this hides ${preview.groups.length} ${
                  preview.groups.length === 1 ? 'category' : 'categories'
                }: ${preview.groups.slice(0, 4).join(', ')}${preview.groups.length > 4 ? '…' : ''}`
              : `Nothing in “${preview.title}” matches these words`
            : 'Words separated by commas'
        }
      >
        <TextSetting
          label="Words that lock a category"
          value={s.lockWords}
          width={460}
          placeholder="adult, xxx, 18+"
          onSave={(v) => {
            setSettings({ lockWords: v })
            flash('words')
          }}
        />
      </Row>
    </Section>
  )
}
