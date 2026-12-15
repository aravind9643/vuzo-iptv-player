import { setFmt, usePlayer } from '../../lib/player'
import { setSettings, useSettings } from '../../lib/settings'
import { Seg, Switch } from '../ui'
import { Section, Row } from './parts'
import { type Flash } from './find'

const GET: Record<'vlc' | 'mpv', [string, string]> = {
  vlc: ['VLC', 'https://www.videolan.org/vlc/'],
  mpv: ['MPV', 'https://mpv.io/installation/']
}

export function PlaybackSection({ flash, flashKey }: Flash): React.JSX.Element {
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
