import { useEffect, useRef, useState } from 'react'
import { useDebounced } from '../../lib/hooks'
import { setState, useStore } from '../../lib/store'
import { AppearanceSection } from './AppearanceSection'
import { PlaybackSection } from './PlaybackSection'
import { CheckerSection } from './CheckerSection'
import { GuideSection } from './GuideSection'
import { LockSection } from './LockSection'
import { DetailsSection } from './DetailsSection'
import { DataSection } from './DataSection'
import { AboutSection } from './AboutSection'
import { Find } from './find'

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
