import { Check } from 'lucide-react'
import clsx from 'clsx'
import { ACCENTS, setAppearance, useAppearance, type Accent } from '../../lib/appearance'
import { Seg, Switch } from '../ui'
import { Section, Row } from './parts'
import { type Flash } from './find'

export function AppearanceSection({ flash, flashKey }: Flash): React.JSX.Element {
  const a = useAppearance((x) => x)
  const set = (k: string, patch: Parameters<typeof setAppearance>[0]): void => {
    setAppearance(patch)
    flash(k)
  }
  return (
    <Section id="appearance" title="Appearance">
      <Row label="Theme" find="dark light mode" saved={flashKey === 'theme'}>
        <Seg
          label="Theme"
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
