import { describe, expect, it } from 'vitest'
import type { PItem } from '../../shared/types'
import { episodeName, groupShows, looksLikeEpisode } from './shows'

describe('episode names', () => {
  it.each([
    ['Harbor City S01E02', 'Harbor City', 1, 2, ''],
    ['Harbor City - S1 E12 - The Pier', 'Harbor City', 1, 12, 'The Pier'],
    ['The.Precinct.S02.E03.720p', 'The Precinct', 2, 3, '720p'],
    ['EN| Kingdom Fall (2019) S03E10', 'EN| Kingdom Fall (2019)', 3, 10, ''],
    ['Flatmates Season 2 Episode 5', 'Flatmates', 2, 5, ''],
    ['Colony 1x07 Pilot', 'Colony', 1, 7, 'Pilot']
  ])('reads %s', (name, show, season, num, title) => {
    expect(episodeName(name)).toEqual({ show, season, num, title })
  })

  it.each(['Heat (1995)', 'Se7en', 'Seven Samurai', 'Screen 1920x1080', 'S01E02'])(
    'leaves %s alone',
    (name) => expect(episodeName(name)).toBeNull()
  )

  it('is stricter for films that might be episodes', () => {
    expect(looksLikeEpisode('Harbor City S01E02')).toBe(true)
    expect(looksLikeEpisode('Colony 1x07')).toBe(false)
  })
})

describe('grouping shows', () => {
  const it_ = (id: string, name: string, logo = ''): PItem => ({
    id,
    name,
    logo,
    group: 'Drama',
    url: `http://h/series/${id}.mkv`
  })

  it('makes one show per name with sorted seasons and episodes', () => {
    const { items, shows } = groupShows([
      it_('a', 'Harbor City S02E01'),
      it_('b', 'Harbor City S01E02', 'poster.png'),
      it_('c', 'Odd file'),
      it_('d', 'harbor city s01e01'),
      it_('e', 'The Precinct S01E01')
    ])
    expect(items.map((i) => i.name)).toEqual(['Harbor City', 'Odd file', 'The Precinct'])
    const show = items[0]
    expect(show).toMatchObject({ url: '', logo: 'poster.png', group: 'Drama', ref: show.id })
    expect(shows[show.id].seasons).toEqual(['1', '2'])
    expect(shows[show.id].episodes.map((e) => [e.id, e.season, e.num, e.title])).toEqual([
      ['d', '1', 1, 'Episode 1'],
      ['b', '1', 2, 'Episode 2'],
      ['a', '2', 1, 'Episode 1']
    ])
    expect(items[1].url).toBe('http://h/series/c.mkv')
  })

  it('keeps show ids stable and drops repeated episodes', () => {
    const one = groupShows([it_('a', 'Colony S01E01'), it_('b', 'Colony S01E01')])
    const two = groupShows([it_('x', 'Colony S01E05')])
    expect(one.items[0].id).toBe(two.items[0].id)
    expect(one.shows[one.items[0].id].episodes).toHaveLength(1)
  })
})
