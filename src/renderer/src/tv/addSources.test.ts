import { describe, expect, it } from 'vitest'
import {
  accountLine,
  formatMac,
  sourceKey,
  textStats,
  withScheme,
  xtreamSource
} from './addSources'

describe('add playlist helpers', () => {
  it('adds http:// to a bare address only', () => {
    expect(withScheme('host.tld:8080/list.m3u')).toBe('http://host.tld:8080/list.m3u')
    expect(withScheme('10.0.0.2:80')).toBe('http://10.0.0.2:80')
    expect(withScheme('https://x.tld')).toBe('https://x.tld')
    expect(withScheme('not a link')).toBe('not a link')
  })
  it('formats a MAC address as it is typed', () => {
    expect(formatMac('001a7912')).toBe('00:1A:79:12')
    expect(formatMac('00-1a-79-12-34-56-99')).toBe('00:1A:79:12:34:56')
  })
  it('spots the same playlist written differently', () => {
    const a = xtreamSource('http://Host.tld:8080/', 'bob', 'pw')
    expect(sourceKey(a)).toBe(sourceKey('http://host.tld:8080/get.php?username=bob&password=x'))
    expect(sourceKey(`${a}#m3u`)).not.toBe(sourceKey(a))
    expect(sourceKey('http://p.tld/c/ 00:1A:79:00:00:01')).toBe(
      sourceKey('http://P.tld/c 00:1A:79:00:00:01')
    )
    expect(sourceKey('#EXTM3U\nhttp://a')).toBe('')
  })
  it('counts pasted channels and groups', () => {
    const t = '#EXTINF:-1 group-title="News",A\nhttp://a\n#EXTINF:-1 group-title="News",B\nhttp://b'
    expect(textStats(t)).toEqual({ entries: 2, groups: 1 })
  })
  it('sums up a login test', () => {
    expect(
      accountLine({
        summary: [
          ['', 'Status', '✅ Active'],
          ['', 'Expiry', '2027-03-03 10:00'],
          ['', 'Max Connections', 2],
          ['', 'Active Connections', 1]
        ],
        days_left: 78
      })
    ).toEqual({
      ok: true,
      text: 'Working · expires 2027-03-03 (78 days) · 1 of 2 connections in use'
    })
    expect(accountLine({ error: 'Login failed' })).toEqual({ ok: false, text: 'Login failed' })
  })
})
