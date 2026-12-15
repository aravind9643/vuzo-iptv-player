import {
  Check,
  CircleCheck,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  RefreshCw,
  RotateCw,
  Trash2,
  Upload
} from 'lucide-react'
import clsx from 'clsx'
import { AnimatePresence, motion } from 'motion/react'
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ACCENTS, setAppearance, useAppearance, type Accent } from '../lib/appearance'
import { ask } from '../lib/confirm'
import { termTest } from '../lib/format'
import { useDebounced } from '../lib/hooks'
import { player, setFmt, usePlayer } from '../lib/player'
import { go } from '../tv/nav'
import { APP_NAME, BACKUP_TAG, BACKUP_TAGS, TAGLINE } from '../../../shared/brand'
import { hashPin, setSettings, settings, useSettings } from '../lib/settings'
import { OPTS_DEFAULT, setState, toast, useStore } from '../lib/store'
import { sizeText } from '../tv/addSources'
import { checkNow, restartToUpdate, useUpdate } from '../lib/update'
import { useActiveDownloads } from './DownloadsView'
import { Button, Seg, Switch } from './ui'

/* ================================================================ search */
/** what the top search box asks for; a section whose title matches shows all its rows */
const Find = createContext('')

function Section({
  id,
  title,
  sub,
  children
}: {
  id: string
  title: string
  sub?: string
  children: React.ReactNode
}): React.JSX.Element {
  const q = useContext(Find)
  const all = !q || termTest(q)(`${title} ${sub ?? ''}`)
  return (
    <section
      id={id}
      data-section
      // hidden while a search matches none of its rows
      className="scroll-mt-6 border-t border-line pt-8 first:border-t-0 first:pt-0 [&:not(:has([data-row]))]:hidden"
    >
      <h2 className="display text-[17px] font-semibold">{title}</h2>
      {sub && <p className="mt-0.5 text-[12.5px] text-muted">{sub}</p>}
      <div className="mt-3 divide-y divide-[var(--line)]">
        <Find.Provider value={all ? '' : q}>{children}</Find.Provider>
      </div>
    </section>
  )
}

/** One setting: what it is on the left, its control on the right; "Saved" flashes after a change. */
function Row({
  label,
  sub,
  find = '',
  saved,
  stack,
  children
}: {
  label: React.ReactNode
  sub?: React.ReactNode
  /** more words to find it by */
  find?: string
  saved?: boolean
  /** put the control under the text instead of beside it */
  stack?: boolean
  children?: React.ReactNode
}): React.JSX.Element | null {
  const q = useContext(Find)
  const text = `${typeof label === 'string' ? label : ''} ${typeof sub === 'string' ? sub : ''} ${find}`
  if (q && !termTest(q)(text)) return null
  return (
    <div
      data-row
      className={clsx('flex gap-x-6 gap-y-3 py-4', stack ? 'flex-col' : 'flex-wrap items-center')}
    >
      <div className="min-w-[220px] flex-1">
        <div className="flex items-center gap-2 text-[13.5px] font-medium">
          {label}
          <AnimatePresence>
            {saved && (
              <motion.span
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="inline-flex items-center gap-1 text-[12px] font-normal text-ok"
              >
                <Check size={13} strokeWidth={2.6} /> Saved
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        {sub && <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{sub}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

/** A text setting: Save shows only while it differs from what is saved; Enter saves, Esc undoes. */
function TextSetting({
  value,
  onSave,
  placeholder,
  width = 300,
  label
}: {
  value: string
  onSave: (v: string) => void
  placeholder?: string
  width?: number
  label: string
}): React.JSX.Element {
  const [draft, setDraft] = useState(value)
  const [was, setWas] = useState(value)
  if (value !== was) {
    setWas(value)
    setDraft(value)
  }
  const dirty = draft.trim() !== value.trim()
  return (
    <>
      <input
        value={draft}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && dirty) onSave(draft.trim())
          if (e.key === 'Escape' && dirty) {
            e.stopPropagation()
            setDraft(value)
          }
        }}
        placeholder={placeholder}
        spellCheck={false}
        style={{ width }}
        className="field h-9 max-w-full px-3 text-[13px] placeholder:text-faint"
      />
      {dirty && (
        <Button size="sm" variant="primary" onClick={() => onSave(draft.trim())}>
          Save
        </Button>
      )}
    </>
  )
}

/** A number on a slider, with its value beside it */
function Slider({
  value,
  min,
  max,
  unit = '',
  onChange,
  label
}: {
  value: number
  min: number
  max: number
  unit?: string
  onChange: (v: number) => void
  label: string
}): React.JSX.Element {
  return (
    <span className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(+e.target.value)}
        className="w-[180px] accent-[var(--accent)]"
      />
      <span className="tnum w-12 text-right text-[13px] font-medium">
        {value}
        {unit}
      </span>
    </span>
  )
}

const NAV = [
  ['appearance', 'Appearance'],
  ['playback', 'Playback'],
  ['checker', 'Link checker'],
  ['guide', 'Programme guide'],
  ['lock', 'Parental lock'],
  ['details', 'Film details'],
  ['data', 'Your data'],
  ['about', 'About']
] as const
type SectionId = (typeof NAV)[number][0]

interface Flash {
  flash: (k: string) => void
  flashKey: string
}

/* ================================================================ page */
export function SettingsView(): React.JSX.Element {
  const q = useDebounced(useStore((x) => x.gq)).trim()
  const rootRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<SectionId>('appearance')
  const [flashKey, setFlashKey] = useState('')
  const flashT = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** show "Saved" beside a setting for a moment */
  const flash = (k: string): void => {
    clearTimeout(flashT.current)
    setFlashKey(k)
    flashT.current = setTimeout(() => setFlashKey(''), 1600)
  }

  // the menu follows the page: the last section whose top has passed, or the last one at the end
  useEffect(() => {
    const sc = rootRef.current?.closest('.overflow-y-auto')
    if (!sc) return
    const onScroll = (): void => {
      const top = sc.getBoundingClientRect().top
      const shown = [...sc.querySelectorAll<HTMLElement>('[data-section]')].filter(
        (s) => s.offsetParent
      )
      // the section whose heading has passed the top third of the view
      const line = Math.max(140, sc.clientHeight / 3)
      let cur = shown[0]
      for (const s of shown) if (s.getBoundingClientRect().top - top <= line) cur = s
      if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) cur = shown[shown.length - 1]
      if (cur) setActive(cur.id as SectionId)
    }
    sc.addEventListener('scroll', onScroll, { passive: true })
    return () => sc.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div ref={rootRef} className="page-in mx-auto flex max-w-[1000px] gap-12 px-8 pb-16 pt-8">
      <nav className="sticky top-8 hidden h-fit w-[180px] flex-none space-y-0.5 lg:block">
        {NAV.map(([id, label]) => (
          <button
            key={id}
            data-on={active === id || undefined}
            onClick={() => {
              setActive(id)
              document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
            }}
            className="nav-item h-9 w-full text-[13px]"
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="settings-list min-w-0 max-w-[720px] flex-1 space-y-10">
        <Find.Provider value={q}>
          <AppearanceSection flash={flash} flashKey={flashKey} />
          <PlaybackSection flash={flash} flashKey={flashKey} />
          <CheckerSection flash={flash} flashKey={flashKey} />
          <GuideSection />
          <LockSection flash={flash} flashKey={flashKey} />
          <DetailsSection />
          <DataSection />
          <AboutSection flash={flash} flashKey={flashKey} />
        </Find.Provider>
        <div className="settings-empty py-16 text-center text-[13px] text-muted">
          No setting matches “{q}”.{' '}
          <button
            onClick={() => setState({ gq: '' })}
            className="text-accent font-medium hover:underline"
          >
            Show all
          </button>
        </div>
      </div>
    </div>
  )
}

/* ================================================================ sections */
function AppearanceSection({ flash, flashKey }: Flash): React.JSX.Element {
  const a = useAppearance((x) => x)
  const set = (k: string, patch: Parameters<typeof setAppearance>[0]): void => {
    setAppearance(patch)
    flash(k)
  }
  return (
    <Section id="appearance" title="Appearance">
      <Row label="Theme" find="dark light mode" saved={flashKey === 'theme'}>
        <Seg
          size="sm"
          value={a.theme}
          onChange={(theme) => set('theme', { theme })}
          options={[
            { v: 'dark', label: 'Dark' },
            { v: 'light', label: 'Light' },
            { v: 'system', label: 'Same as Windows' }
          ]}
        />
      </Row>
      <Row
        label="Accent colour"
        sub={ACCENTS[a.accent].label}
        find="color"
        saved={flashKey === 'accent'}
      >
        <div className="flex gap-2" role="radiogroup" aria-label="Accent colour">
          {(Object.keys(ACCENTS) as Accent[]).map((k) => (
            <button
              key={k}
              role="radio"
              aria-checked={a.accent === k}
              title={ACCENTS[k].label}
              onClick={() => set('accent', { accent: k })}
              className={clsx(
                'press grid h-8 w-8 place-items-center rounded-full ring-offset-2 ring-offset-[var(--bg)] transition-shadow',
                a.accent === k
                  ? 'ring-2 ring-[var(--text)]'
                  : 'hover:ring-2 hover:ring-[var(--line-2)]'
              )}
              style={{ background: ACCENTS[k].a }}
            >
              {a.accent === k && <Check size={15} strokeWidth={3} className="text-[#0b0a12]" />}
            </button>
          ))}
        </div>
      </Row>
      <Row label="Poster size" sub="In the Movies and Series grids" saved={flashKey === 'poster'}>
        <Seg
          size="sm"
          value={a.poster}
          onChange={(poster) => set('poster', { poster })}
          options={[
            { v: 's', label: 'Small' },
            { v: 'm', label: 'Medium' },
            { v: 'l', label: 'Large' }
          ]}
        />
      </Row>
      <Row
        label="Compact channel list"
        sub="One line per channel in Live TV, so more fit on screen"
        find="density dense rows channels live"
        saved={flashKey === 'dense'}
      >
        <Switch checked={a.dense} onChange={(dense) => set('dense', { dense })} />
      </Row>
      <Row
        label="Icon-only sidebar"
        sub="Names appear when you rest the pointer on it"
        find="rail menu compact"
        saved={flashKey === 'rail'}
      >
        <Switch checked={a.rail} onChange={(rail) => set('rail', { rail })} />
      </Row>
      <Row
        label="Reduce motion"
        sub="Turn off animations and transitions"
        find="animation accessibility"
        saved={flashKey === 'calm'}
      >
        <Switch checked={a.calm} onChange={(calm) => set('calm', { calm })} />
      </Row>
    </Section>
  )
}

const GET: Record<'vlc' | 'mpv', [string, string]> = {
  vlc: ['VLC', 'https://www.videolan.org/vlc/'],
  mpv: ['MPV', 'https://mpv.io/installation/']
}

function PlaybackSection({ flash, flashKey }: Flash): React.JSX.Element {
  const s = useSettings((x) => x)
  const fmt = usePlayer((x) => x.fmt)
  const externals = usePlayer((x) => x.externals)
  const missing = (['vlc', 'mpv'] as const).filter((k) => !externals.includes(k))
  return (
    <Section id="playback" title="Playback">
      <Row
        label="Play streams with"
        find="vlc mpv external player"
        saved={flashKey === 'player'}
        sub={
          missing.length ? (
            <>
              {missing.map((k) => GET[k][0]).join(' and ')}{' '}
              {missing.length > 1 ? 'aren’t' : 'isn’t'} installed.{' '}
              {missing.map((k, i) => (
                <span key={k}>
                  {i > 0 && ' · '}
                  <a
                    href={GET[k][1]}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent hover:underline"
                  >
                    Get {GET[k][0]}
                  </a>
                </span>
              ))}
              , then restart the app.
            </>
          ) : (
            'VLC and MPV open in their own window'
          )
        }
      >
        <Seg
          size="sm"
          value={s.defaultPlayer}
          onChange={(v) => {
            setSettings({ defaultPlayer: v })
            flash('player')
          }}
          options={[
            { v: 'builtin', label: 'Built-in' },
            ...(['vlc', 'mpv'] as const).map((k) => ({
              v: k,
              label: GET[k][0],
              disabled: !externals.includes(k),
              title: externals.includes(k) ? undefined : `${GET[k][0]} isn’t installed`
            }))
          ]}
        />
      </Row>
      <Row
        label="Live stream format"
        find="xtream mpeg-ts hls m3u8 stutter"
        saved={flashKey === 'fmt'}
        sub="For Xtream logins. Standard works on most servers; try HLS if channels stutter. Changing it reloads an open Xtream playlist."
      >
        <Seg
          size="sm"
          value={fmt}
          onChange={(v) => {
            setFmt(v)
            flash('fmt')
          }}
          options={[
            { v: 'ts', label: 'Standard', title: 'MPEG-TS' },
            { v: 'm3u8', label: 'HLS', title: 'HTTP Live Streaming (.m3u8)' }
          ]}
        />
      </Row>
      <Row
        label="Reopen the last playlist on start"
        sub="Opens the playlist you used last when the app starts"
        saved={flashKey === 'resume'}
      >
        <Switch
          checked={s.resumeLast}
          onChange={(v) => {
            setSettings({ resumeLast: v })
            flash('resume')
          }}
        />
      </Row>
    </Section>
  )
}

function CheckerSection({ flash, flashKey }: Flash): React.JSX.Element {
  const opts = useStore((x) => x.opts)
  const set = (k: string, patch: Partial<typeof opts>): void => {
    setState({ opts: { ...opts, ...patch } })
    flash(k)
  }
  const isDefault = JSON.stringify(opts) === JSON.stringify(OPTS_DEFAULT)
  return (
    <Section
      id="checker"
      title="Link checker"
      sub="How playlists are checked. The checker’s Options change these too."
    >
      <Row
        label="Checks at a time"
        sub="More is faster; fewer is gentler on the server"
        find="parallel workers speed"
        saved={flashKey === 'workers'}
      >
        <Slider
          label="Checks at a time"
          value={opts.workers}
          min={1}
          max={64}
          onChange={(workers) => set('workers', { workers })}
        />
      </Row>
      <Row
        label="Time to wait for each stream"
        find="timeout seconds"
        saved={flashKey === 'timeout'}
      >
        <Slider
          label="Time to wait for each stream"
          value={opts.timeout}
          min={2}
          max={60}
          unit=" s"
          onChange={(timeout) => set('timeout', { timeout })}
        />
      </Row>
      <Row label="Check at most" find="limit" saved={flashKey === 'limit'}>
        <Seg
          size="sm"
          value={String(opts.limit)}
          onChange={(v) => set('limit', { limit: +v })}
          options={[
            { v: '0', label: 'All' },
            { v: '100', label: '100' },
            { v: '500', label: '500' },
            { v: '2000', label: '2,000' }
          ]}
        />
      </Row>
      <Row
        label="Live channels only"
        sub="Skip films and series when checking a playlist"
        find="vod movies"
        saved={flashKey === 'live'}
      >
        <Switch checked={opts.liveOnly} onChange={(liveOnly) => set('live', { liveOnly })} />
      </Row>
      {!isDefault && (
        <Row
          label="Default values"
          sub="20 at a time · 10 s · all · live only"
          saved={flashKey === 'defaults'}
        >
          <Button size="sm" variant="ghost" onClick={() => set('defaults', OPTS_DEFAULT)}>
            Reset
          </Button>
        </Row>
      )}
    </Section>
  )
}

function GuideSection(): React.JSX.Element {
  const sources = usePlayer((x) => x.sources)
  const cur = usePlayer((x) => x.sources.find((s) => s.source === x.source))
  const over = useSettings((x) => x.epgOverride)
  const chosen = sources.filter((s) => s.key && over[s.key]).length
  return (
    <Section
      id="guide"
      title="Programme guide"
      sub="Each playlist uses the guide it comes with, unless you choose another in its Edit dialog."
    >
      <Row
        label={cur ? `Guide for “${cur.title}”` : 'Guides'}
        find="epg xmltv guide"
        sub={
          cur
            ? cur.key && over[cur.key]
              ? 'A guide you chose'
              : 'From the playlist'
            : chosen
              ? `${chosen} of your playlists ${chosen === 1 ? 'uses a guide' : 'use guides'} you chose`
              : 'All your playlists use the guide they come with'
        }
      >
        {cur?.key ? (
          <Button size="sm" onClick={() => player.set({ adding: { edit: cur, focus: 'guide' } })}>
            Change
          </Button>
        ) : (
          <Button size="sm" onClick={() => go('playlists')} disabled={!sources.length}>
            Open Playlists
          </Button>
        )}
      </Row>
    </Section>
  )
}

/** Which categories of the open playlist these words would hide */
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

function LockSection({ flash, flashKey }: Flash): React.JSX.Element {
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

function DetailsSection(): React.JSX.Element {
  const saved = useSettings((x) => x.tmdbKey)
  const [editing, setEditing] = useState(false)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const test = async (): Promise<void> => {
    if (!key.trim()) return
    setBusy(true)
    const r = await fetch(
      `https://api.themoviedb.org/3/configuration?api_key=${encodeURIComponent(key.trim())}`
    ).catch(() => null)
    setBusy(false)
    if (r?.ok) {
      setSettings({ tmdbKey: key.trim() })
      setKey('')
      setEditing(false)
      toast('TMDB key works and is saved', 'ok')
    } else toast(r?.status === 401 ? 'TMDB refused this key' : 'Could not reach TMDB', 'bad')
  }
  return (
    <Section
      id="details"
      title="Film and series details"
      sub="Plots, cast, backdrops and trailers from TMDB"
    >
      {saved && !editing ? (
        <Row
          label={
            <span className="inline-flex items-center gap-1.5">
              <CircleCheck size={15} className="text-ok" /> Connected to TMDB
            </span>
          }
          sub="Your key is saved on this computer"
          find="tmdb api key"
        >
          <Button size="sm" onClick={() => setEditing(true)}>
            Change key
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
              if (
                await ask({
                  title: 'Remove the TMDB key?',
                  body: 'Films and series will show only what the playlist provides.',
                  confirm: 'Remove key',
                  danger: true
                })
              ) {
                setSettings({ tmdbKey: '' })
                toast('TMDB key removed', 'ok')
              }
            }}
          >
            Remove
          </Button>
        </Row>
      ) : (
        <Row
          label="TMDB API key (v3)"
          sub={
            <>
              Free from{' '}
              <a
                href="https://www.themoviedb.org/settings/api"
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                themoviedb.org
              </a>
              , under Settings › API. It stays on this computer.
            </>
          }
          find="tmdb api key"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void test()
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Paste your API key"
              aria-label="TMDB API key"
              className="field h-9 w-[260px] max-w-full px-3 text-[13px] placeholder:text-faint"
            />
            <Button type="submit" size="sm" variant="primary" disabled={!key.trim() || busy}>
              {busy ? 'Testing…' : 'Test and save'}
            </Button>
            {editing && (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
          </form>
        </Row>
      )}
    </Section>
  )
}

const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`
const countPositions = (): number =>
  Object.keys(localStorage).filter((k) => k.startsWith('pos:')).length

function DataSection(): React.JSX.Element {
  const lib = usePlayer((x) => x.lib)
  const favs = usePlayer((x) => x.favs.length)
  const recent = usePlayer((x) => x.recent.length)
  const progress = usePlayer((x) => x.progress.length)
  const sources = usePlayer((x) => x.sources)
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof window.api.app.usage>> | null>(null)
  const [positions, setPositions] = useState(countPositions)
  const refresh = (): void => {
    setPositions(countPositions())
    void window.api.app.usage().then(setUsage)
  }
  useEffect(() => {
    void window.api.app.usage().then(setUsage)
  }, [])
  const clear = async (
    title: string,
    body: string,
    confirm: string,
    run: () => void | Promise<void>
  ): Promise<void> => {
    if (!(await ask({ title, body, confirm, danger: true }))) return
    await run()
    refresh()
  }

  const backup = async (): Promise<void> => {
    const data: Record<string, string> = {}
    for (const k of Object.keys(localStorage)) data[k] = localStorage.getItem(k) ?? ''
    const text = JSON.stringify({
      app: BACKUP_TAG,
      version: 1,
      created: new Date().toISOString(),
      data
    })
    const where = await window.api.app.saveBackup(text)
    if (where) toast(`Backup saved to ${where}`, 'ok')
  }
  const restore = async (): Promise<void> => {
    const text = await window.api.app.openBackup()
    if (!text) return
    let b: { app?: string; created?: string; data?: Record<string, string> }
    try {
      b = JSON.parse(text)
    } catch {
      return toast('This file is not a backup of this app', 'bad')
    }
    if (!BACKUP_TAGS.includes(b.app ?? '') || !b.data || typeof b.data !== 'object')
      return toast('This file is not a backup of this app', 'bad')
    let n = 0
    try {
      n = (JSON.parse(b.data['player.sources'] ?? '[]') as unknown[]).length
    } catch {
      /* counted as none */
    }
    if (
      !(await ask({
        title: 'Restore this backup?',
        body: `It replaces your playlists, favourites, positions and settings with the ones saved ${
          b.created ? `on ${new Date(b.created).toLocaleDateString()}` : 'in it'
        } (${plural(n, 'playlist')}). The app reloads afterwards.`,
        confirm: 'Restore',
        danger: true
      }))
    )
      return
    localStorage.clear()
    for (const [k, v] of Object.entries(b.data))
      if (typeof v === 'string') localStorage.setItem(k, v)
    location.reload()
  }

  return (
    <Section id="data" title="Your data" sub="Everything is kept on this computer only">
      {lib && (
        <Row
          label={`Favourites and history of “${lib.title}”`}
          sub={`${plural(favs, 'favourite')} · ${recent.toLocaleString()} recently watched · ${progress.toLocaleString()} in progress`}
          find="favorites recent"
        >
          <Button
            size="sm"
            variant="danger"
            icon={<Trash2 size={13} />}
            disabled={!favs && !recent && !progress}
            onClick={() =>
              clear(
                `Clear favourites and history of “${lib.title}”?`,
                `${plural(favs, 'favourite')}, ${recent.toLocaleString()} recently watched and ${progress.toLocaleString()} in progress will be forgotten.`,
                'Clear',
                () => {
                  for (const k of ['fav', 'recent', 'progress'])
                    localStorage.removeItem(`player.${k}.${lib.key}`)
                  player.set({ favs: [], recent: [], progress: [] })
                  toast('Cleared', 'ok')
                }
              )
            }
          >
            Clear
          </Button>
        </Row>
      )}
      <Row
        label="Resume positions"
        sub={`Where to carry on watching ${plural(positions, 'film or episode', 'films and episodes')}`}
        find="progress continue"
      >
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 size={13} />}
          disabled={!positions}
          onClick={() =>
            clear(
              'Clear all resume positions?',
              `${plural(positions, 'film or episode', 'films and episodes')} will start from the beginning next time.`,
              'Clear positions',
              () => {
                Object.keys(localStorage)
                  .filter((k) => k.startsWith('pos:'))
                  .forEach((k) => localStorage.removeItem(k))
                toast('Positions cleared', 'ok')
              }
            )
          }
        >
          Clear
        </Button>
      </Row>
      <Row
        label="Playlist copies"
        sub={
          usage
            ? `${plural(usage.cache.files, 'playlist')} · ${sizeText(usage.cache.bytes)}. Playlists open from these until you reload them.`
            : 'Counting…'
        }
        find="cache storage disk space"
      >
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 size={13} />}
          disabled={!usage?.cache.files}
          onClick={() =>
            clear(
              'Delete the playlist copies?',
              `${sizeText(usage?.cache.bytes ?? 0)} is freed. Each playlist downloads again from its server the next time you open it.`,
              'Delete copies',
              async () => {
                const n = await window.api.app.clearCache()
                toast(`Deleted ${plural(n, 'copy', 'copies')}`, 'ok')
              }
            )
          }
        >
          Clear
        </Button>
      </Row>
      <Row
        label="Saved checks"
        sub={
          usage
            ? `${plural(usage.checks.files, 'check')} · ${sizeText(usage.checks.bytes)}`
            : 'Counting…'
        }
        find="history checker results"
      >
        <Button
          size="sm"
          variant="ghost"
          icon={<FolderOpen size={13} />}
          onClick={() => window.api.history.folder()}
        >
          Open folder
        </Button>
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 size={13} />}
          disabled={!usage?.checks.files}
          onClick={() =>
            clear(
              'Delete every saved check?',
              `All ${plural(usage?.checks.files ?? 0, 'saved check')} are deleted. This can’t be undone.`,
              'Delete all',
              async () => {
                await window.api.history.remove()
                setState({ result: null })
                toast('Saved checks deleted', 'ok')
              }
            )
          }
        >
          Delete
        </Button>
      </Row>
      <Row
        label="Saved playlists"
        sub={`${plural(sources.length, 'playlist')}, with their logins. The playlists on the servers are not touched.`}
        find="sources forget"
      >
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 size={13} />}
          disabled={!sources.length}
          onClick={() =>
            clear(
              'Forget every saved playlist?',
              `${plural(sources.length, 'playlist')} and their logins are removed from this computer. You can add them again later.`,
              'Forget all',
              () => {
                localStorage.removeItem('player.sources')
                player.set({ sources: [] })
                toast('Saved playlists forgotten', 'ok')
              }
            )
          }
        >
          Clear
        </Button>
      </Row>
      <Row
        label="Backup"
        sub="Playlists, favourites, positions and settings in one file. It includes your logins, so keep it private."
        find="export import restore"
      >
        <Button size="sm" icon={<Download size={13} />} onClick={() => void backup()}>
          Export…
        </Button>
        <Button size="sm" icon={<Upload size={13} />} onClick={() => void restore()}>
          Restore…
        </Button>
      </Row>
    </Section>
  )
}

function AboutSection({ flash, flashKey }: Flash): React.JSX.Element {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof window.api.app.info>> | null>(null)
  useEffect(() => {
    void window.api.app.info().then(setInfo)
  }, [])
  return (
    <Section id="about" title="About">
      <Row
        label={APP_NAME}
        sub={
          <>
            {TAGLINE}
            {info && (
              <span className="block text-faint">
                Version {info.version} · Electron {info.electron}
              </span>
            )}
          </>
        }
        find="version name"
      />
      <UpdateRows flash={flash} flashKey={flashKey} />
      <Row
        label="Data folder"
        sub={<span className="mono break-all text-[12px]">{info?.data}</span>}
        find="files location"
      >
        <Button
          size="sm"
          variant="ghost"
          icon={<FolderOpen size={13} />}
          onClick={() => window.api.app.openData()}
        >
          Open
        </Button>
      </Row>
      <Row
        label="Log"
        sub="Warnings and errors, without passwords. Useful when reporting a problem."
        find="debug errors"
      >
        <Button
          size="sm"
          variant="ghost"
          icon={<FileText size={13} />}
          onClick={() => window.api.app.openLog()}
        >
          Open log
        </Button>
      </Row>
    </Section>
  )
}

/** Which version is newest, and the way to get it. */
function UpdateRows({ flash, flashKey }: Flash): React.JSX.Element {
  const u = useUpdate((s) => s)
  const auto = useSettings((s) => s.autoUpdate)
  const downloads = useActiveDownloads()
  const v = u.version
  const when = u.checked
    ? new Date(u.checked).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : ''
  const text = {
    off: 'Updates are checked by the installed app, not when it runs from source.',
    idle: 'New versions come from the app’s GitHub releases.',
    checking: 'Looking for a new version…',
    none: `You have the latest version${when ? `, checked at ${when}` : ''}.`,
    available: `Version ${v} is out. Download it and install it over this one; your playlists and settings stay.`,
    downloading: `Downloading version ${v}… ${Math.round(u.percent ?? 0)}%`,
    ready: `Version ${v} is downloaded. Restart the app to finish updating.`,
    error: `Couldn’t check: ${u.error}.`
  }[u.status]
  return (
    <>
      <Row label="Updates" sub={text} find="update upgrade new version download">
        {u.status === 'ready' ? (
          <Button
            size="sm"
            variant="primary"
            icon={<RotateCw size={13} />}
            onClick={() => void restartToUpdate(downloads)}
          >
            Restart and update
          </Button>
        ) : u.status === 'available' ? (
          <Button
            size="sm"
            variant="primary"
            icon={<ExternalLink size={13} />}
            onClick={() => void window.api.update.openPage()}
          >
            Download
          </Button>
        ) : (
          <Button
            size="sm"
            icon={
              <RefreshCw size={13} className={clsx(u.status === 'checking' && 'animate-spin')} />
            }
            disabled={u.status === 'off' || u.status === 'checking' || u.status === 'downloading'}
            onClick={() => void checkNow()}
          >
            Check now
          </Button>
        )}
      </Row>
      <Row
        label="Check for updates automatically"
        sub={
          u.canInstall || u.status === 'off'
            ? 'When the app starts and every few hours. A new version downloads in the background and is installed when you restart.'
            : 'When the app starts and every few hours. You’re told when a new version is out.'
        }
        find="update automatic"
        saved={flashKey === 'update'}
      >
        <Switch
          checked={auto}
          onChange={(autoUpdate) => {
            setSettings({ autoUpdate })
            flash('update')
          }}
        />
      </Row>
    </>
  )
}
