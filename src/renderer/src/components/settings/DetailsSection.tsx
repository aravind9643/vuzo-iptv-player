import { CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { ask } from '../../lib/confirm'
import { setSettings, useSettings } from '../../lib/settings'
import { toast } from '../../lib/store'
import { Button } from '../ui'
import { Section, Row } from './parts'

export function DetailsSection(): React.JSX.Element {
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
