import { describe, expect, it } from 'vitest'
import { groupCats, splitCat } from './catGroups'

describe('splitCat', () => {
  it('reads the common prefix styles', () => {
    expect(splitCat('UK | News')).toEqual({ key: 'UK', rest: 'News' })
    expect(splitCat('|UK| News')).toEqual({ key: 'UK', rest: 'News' })
    expect(splitCat('UK: Sports')).toEqual({ key: 'UK', rest: 'Sports' })
    expect(splitCat('EN - Movies')).toEqual({ key: 'EN', rest: 'Movies' })
    expect(splitCat('[DE] Kids')).toEqual({ key: 'DE', rest: 'Kids' })
  })
  it('leaves plain names and hyphenated words alone', () => {
    expect(splitCat('News')).toBeNull()
    expect(splitCat('Sci-Fi')).toBeNull()
    expect(splitCat('A very long prefix that is no prefix | x')).toBeNull()
  })
})

describe('groupCats', () => {
  it('gathers shared prefixes at the first one and keeps the rest in order', () => {
    const out = groupCats([
      ['News', 3],
      ['UK | General', 5],
      ['Sports', 2],
      ['UK | Sports', 4],
      ['US | Locals', 1]
    ])
    expect(out.map((e) => (e.kind === 'cat' ? e.row.label : `[${e.key}]`))).toEqual([
      'News',
      '[UK]',
      'Sports',
      'US | Locals'
    ])
    const uk = out[1]
    expect(uk.kind === 'group' && uk.n).toBe(9)
    expect(uk.kind === 'group' && uk.rows.map((r) => [r.name, r.label])).toEqual([
      ['UK | General', 'General'],
      ['UK | Sports', 'Sports']
    ])
  })
  it('does not group when one heading would hold everything', () => {
    const out = groupCats([
      ['UK | News', 1],
      ['UK | Sports', 1]
    ])
    expect(out.every((e) => e.kind === 'cat')).toBe(true)
  })
  it('matches prefixes regardless of case', () => {
    const out = groupCats([
      ['uk | a', 1],
      ['UK | b', 1],
      ['Other', 1]
    ])
    expect(out[0].kind).toBe('group')
  })
})
