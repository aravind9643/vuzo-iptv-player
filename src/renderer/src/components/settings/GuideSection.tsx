import { player, usePlayer } from '../../lib/player'
import { go } from '../../tv/nav'
import { useSettings } from '../../lib/settings'
import { Button } from '../ui'
import { Section, Row } from './parts'

export function GuideSection(): React.JSX.Element {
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
