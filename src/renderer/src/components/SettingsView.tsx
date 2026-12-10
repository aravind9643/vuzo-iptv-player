import { motion } from 'motion/react'
import {
  BookOpen,
  CalendarDays,
  Database,
  Eye,
  KeyRound,
  Lock,
  MonitorPlay,
  Trash2
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { player, setFmt, usePlayer } from '../lib/player'
import { hashPin, setSettings, useSettings } from '../lib/settings'
import { setTheme, toast, useStore } from '../lib/store'
import { Button, Seg, Switch, spring } from './ui'

function Section({
  icon,
  title,
  sub,
  children
}: {
  icon: React.ReactNode
  title: string
  sub?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
      className="glass rounded-2xl p-5"
    >
      <div className="mb-4 flex items-start gap-3">
        <div className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
          {icon}
        </div>
        <div>
          <div className="text-[15px] font-semibold">{title}</div>
          {sub && <div className="text-[12.5px] text-muted">{sub}</div>}
        </div>
      </div>
      <div className="space-y-4 pl-12">{children}</div>
    </motion.section>
  )
}
function Row({
  label,
  sub,
  children
}: {
  label: string
  sub?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-[200px] flex-1">
        <div className="text-[13.5px]">{label}</div>
        {sub && <div className="text-[12px] text-faint">{sub}</div>}
      </div>
      {children}
    </div>
  )
}

export function SettingsView(): React.JSX.Element {
  const s = useSettings((x) => x)
  const theme = useStore((x) => x.theme)
  const fmt = usePlayer((x) => x.fmt)
  const lib = usePlayer((x) => x.lib)
  const externals = usePlayer((x) => x.externals)
  const [epg, setEpg] = useState('')
  const [key, setKey] = useState(s.tmdbKey)
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [words, setWords] = useState(s.lockWords)
  useEffect(() => setEpg(lib ? (s.epgOverride[lib.key] ?? '') : ''), [lib, s.epgOverride])

  const saveEpg = (v: string): void => {
    if (!lib) return
    const o = { ...s.epgOverride }
    if (v.trim()) o[lib.key] = v.trim()
    else delete o[lib.key]
    setSettings({ epgOverride: o })
    toast('Guide saved — reopening the source', 'ok')
    void import('../lib/player').then((p) => p.openSource(player.get().source))
  }
  const testKey = async (): Promise<void> => {
    if (!key.trim()) {
      setSettings({ tmdbKey: '' })
      return toast('TMDB key removed', 'ok')
    }
    const r = await fetch(
      `https://api.themoviedb.org/3/configuration?api_key=${encodeURIComponent(key.trim())}`
    ).catch(() => null)
    if (r?.ok) {
      setSettings({ tmdbKey: key.trim() })
      toast('TMDB key works and is saved', 'ok')
    } else toast(r?.status === 401 ? 'TMDB refused this key' : 'Could not reach TMDB', 'bad')
  }

  const savedKey = useSettings((x) => x.tmdbKey)
  return (
    <div className="mx-auto max-w-[860px] space-y-4 px-8 py-8">
      <h1 className="grad-text text-[28px] font-semibold tracking-tight">Settings</h1>

      <Section icon={<MonitorPlay size={17} />} title="Playback">
        <Row
          label="Play streams with"
          sub={
            externals.length
              ? 'VLC and MPV open in their own window'
              : 'Install VLC or MPV to use them here'
          }
        >
          <Seg
            size="sm"
            value={s.defaultPlayer}
            onChange={(v) => {
              if (v !== 'builtin' && !externals.includes(v))
                return toast(`${v.toUpperCase()} was not found on this PC`, 'bad')
              setSettings({ defaultPlayer: v })
            }}
            options={[
              { v: 'builtin', label: 'Built-in' },
              { v: 'vlc', label: 'VLC' },
              { v: 'mpv', label: 'MPV' }
            ]}
          />
        </Row>
        <Row
          label="Xtream live format"
          sub="MPEG-TS works on most servers; try HLS if channels stutter"
        >
          <Seg
            size="sm"
            value={fmt}
            onChange={setFmt}
            options={[
              { v: 'ts', label: 'MPEG-TS' },
              { v: 'm3u8', label: 'HLS' }
            ]}
          />
        </Row>
        <Row label="Reopen the last source on start">
          <Switch checked={s.resumeLast} onChange={(v) => setSettings({ resumeLast: v })} />
        </Row>
        <Row label="Theme">
          <Seg
            size="sm"
            value={theme}
            onChange={setTheme}
            options={[
              { v: 'dark', label: 'Dark' },
              { v: 'light', label: 'Light' }
            ]}
          />
        </Row>
      </Section>

      <Section
        icon={<CalendarDays size={17} />}
        title="Programme guide"
        sub={lib ? `For ${lib.title}` : 'Open a source to set its guide'}
      >
        {lib ? (
          <>
            <Row
              label="Guide address"
              sub={
                lib.epgUrl && !s.epgOverride[lib.key]
                  ? `From the source: ${lib.epgUrl.replace(/password=[^&]+/, 'password=•••')}`
                  : 'An XMLTV link (.xml or .xml.gz) or a file on this PC'
              }
            >
              <input
                value={epg}
                onChange={(e) => setEpg(e.target.value)}
                placeholder="https://…/epg.xml.gz"
                className="field h-9 w-full max-w-[380px] px-3 text-[13px]"
              />
            </Row>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={async () => {
                  const f = await window.api.player.pickXmltv()
                  if (f) {
                    setEpg(f)
                    saveEpg(f)
                  }
                }}
              >
                Choose a file…
              </Button>
              <Button size="sm" variant="primary" onClick={() => saveEpg(epg)}>
                Save
              </Button>
              {s.epgOverride[lib.key] && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEpg('')
                    saveEpg('')
                  }}
                >
                  Use the source's guide
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="text-[13px] text-muted">No source is open.</div>
        )}
      </Section>

      <Section
        icon={<Lock size={17} />}
        title="Parental lock"
        sub="Hide categories until a PIN is entered"
      >
        {s.pinHash ? (
          <>
            <Row
              label="Lock is on"
              sub="Locked categories are hidden from lists, search and the guide"
            >
              <Button size="sm" variant="danger" onClick={() => setSettings({ pinHash: '' })}>
                Turn off
              </Button>
            </Row>
            <Row label="Lock categories containing" sub="Comma-separated words">
              <input
                value={words}
                onChange={(e) => setWords(e.target.value)}
                onBlur={() => setSettings({ lockWords: words })}
                className="field h-9 w-full max-w-[380px] px-3 text-[13px]"
              />
            </Row>
          </>
        ) : (
          <Row label="Choose a PIN" sub="4 or more digits">
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="PIN"
              className="field h-9 w-24 px-3 text-[13px]"
            />
            <input
              type="password"
              inputMode="numeric"
              value={pin2}
              onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))}
              placeholder="Again"
              className="field h-9 w-24 px-3 text-[13px]"
            />
            <Button
              size="sm"
              variant="primary"
              disabled={pin.length < 4 || pin !== pin2}
              onClick={async () => {
                setSettings({ pinHash: await hashPin(pin), lockWords: words })
                setPin('')
                setPin2('')
                toast('Parental lock is on', 'ok')
              }}
            >
              Turn on
            </Button>
          </Row>
        )}
      </Section>

      <Section
        icon={<BookOpen size={17} />}
        title="Film and series details"
        sub="Plots, cast, backdrops and trailers from TMDB"
      >
        <Row
          label="TMDB API key (v3)"
          sub="Free at themoviedb.org › Settings › API. Stays on this PC."
        >
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="API key"
            className="field h-9 w-full max-w-[300px] px-3 text-[13px]"
          />
          <Button size="sm" variant="primary" icon={<KeyRound size={13} />} onClick={testKey} disabled={!key.trim() && !savedKey}>
            {key.trim() ? 'Test and save' : savedKey ? 'Remove' : 'Save'}
          </Button>
        </Row>
      </Section>

      <Section icon={<Database size={17} />} title="Your data" sub="Kept on this PC only">
        {lib && (
          <Row label={`Favourites, recently watched and progress for ${lib.title}`}>
            <Button
              size="sm"
              variant="danger"
              icon={<Trash2 size={13} />}
              onClick={() => {
                if (!confirm('Clear favourites, recently watched and progress for this source?'))
                  return
                for (const k of ['fav', 'recent', 'progress'])
                  localStorage.removeItem(`player.${k}.${lib.key}`)
                player.set({ favs: [], recent: [], progress: [] })
                toast('Cleared', 'ok')
              }}
            >
              Clear
            </Button>
          </Row>
        )}
        <Row label="Recent sources list">
          <Button
            size="sm"
            variant="danger"
            icon={<Trash2 size={13} />}
            onClick={() => {
              localStorage.removeItem('player.sources')
              player.set({ sources: [] })
              toast('Cleared', 'ok')
            }}
          >
            Clear
          </Button>
        </Row>
        <Row label="Film and episode positions" sub="Where to resume each one">
          <Button
            size="sm"
            variant="danger"
            icon={<Eye size={13} />}
            onClick={() => {
              Object.keys(localStorage)
                .filter((k) => k.startsWith('pos:'))
                .forEach((k) => localStorage.removeItem(k))
              toast('Cleared', 'ok')
            }}
          >
            Clear
          </Button>
        </Row>
      </Section>
    </div>
  )
}
