import { OPTS_DEFAULT, setState, useStore } from '../../lib/store'
import { Button, Seg, Switch } from '../ui'
import { Section, Row, Slider } from './parts'
import { type Flash } from './find'

export function CheckerSection({ flash, flashKey }: Flash): React.JSX.Element {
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
