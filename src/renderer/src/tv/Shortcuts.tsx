import { Keyboard } from 'lucide-react'
import { Kbd, Modal, ModalHeader } from '../components/ui'
import { player, usePlayer } from '../lib/player'

const GROUPS: { title: string; keys: [string[], string][] }[] = [
  {
    title: 'Go to',
    keys: [
      [['D'], 'Home'],
      [['L'], 'Live TV'],
      [['G'], 'TV guide'],
      [['M'], 'Movies'],
      [['S'], 'Series'],
      [['F'], 'All favourites'],
      [['R'], 'Watch history'],
      [['P'], 'Playlists'],
      [['H'], 'Link checker and saved checks']
    ]
  },
  {
    title: 'Anywhere',
    keys: [
      [['Ctrl', 'K'], 'Find anything, run a command'],
      [['/'], 'Search this section'],
      [['Alt', '←'], 'Back'],
      [['Esc'], 'Close, or go back'],
      [['?'], 'This sheet']
    ]
  },
  {
    title: 'Categories and channels',
    keys: [
      [['↑', '↓'], 'Move through the list'],
      [['PgUp', 'PgDn'], 'A screen at a time'],
      [['←', '→'], 'Between categories and channels'],
      [['Enter'], 'Watch the channel, or open the category'],
      [['Click'], 'See a channel’s programmes; click again to watch']
    ]
  },
  {
    title: 'Movies and Series',
    keys: [
      [['↑', '↓', '←', '→'], 'Move between posters'],
      [['Home', 'End'], 'First / last poster'],
      [['Enter'], 'Open the film or series']
    ]
  },
  {
    title: 'Watching',
    keys: [
      [['Space'], 'Play / pause'],
      [['F'], 'Full screen'],
      [['M'], 'Mute'],
      [['↑', '↓'], 'Volume (outside the lists)'],
      [['←', '→'], 'Back / forward 10 s'],
      [['[', ']'], 'Previous / next channel or episode'],
      [['0–9'], 'Jump to a channel number'],
      [['T'], 'Theater mode in Live TV'],
      [['A'], 'Fit, fill or stretch'],
      [['C'], 'Subtitles on / off'],
      [['I'], 'Stream info'],
      [['R'], 'Reload the stream']
    ]
  }
]

/** "?": every keyboard shortcut on one sheet. */
export function Shortcuts(): React.JSX.Element {
  const open = usePlayer((s) => s.help)
  const close = (): void => player.set({ help: false })
  return (
    <Modal open={open} onClose={close} width={860}>
      <ModalHeader
        title={
          <span className="inline-flex items-center gap-2">
            <Keyboard size={17} className="text-accent" /> Keyboard shortcuts
          </span>
        }
        sub="When the player is on screen its keys come first: F is full screen there, Favourites elsewhere."
        onClose={close}
      />
      <div className="grid gap-x-8 gap-y-6 overflow-y-auto p-6 md:grid-cols-3">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <div className="eyebrow mb-2.5 text-faint">{g.title}</div>
            <div className="space-y-1.5">
              {g.keys.map(([k, label]) => (
                <div key={label} className="flex items-center gap-3 text-[13px]">
                  <span className="min-w-0 flex-1 text-muted">{label}</span>
                  <span className="flex flex-none gap-1">
                    {k.map((x) => (
                      <Kbd key={x}>{x}</Kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  )
}
