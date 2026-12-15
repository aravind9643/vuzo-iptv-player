import { describe, expect, it } from 'vitest'
import {
  fileName,
  initials,
  linkName,
  ownName,
  sourceHint,
  stalkerName,
  uniqueName,
  xtreamName
} from './playlistName'

describe('playlist names', () => {
  it('reads the name a playlist gives itself', () => {
    expect(ownName('#EXTM3U\n#PLAYLIST: My TV \n#EXTINF:-1,A\nhttp://a')).toBe('My TV')
    expect(ownName('#EXTM3U x-tvg-url="g.xml" name="Sports"\n')).toBe('Sports')
    expect(ownName('#EXTM3U\n#EXTINF:-1 tvg-name="Chan",Chan\nhttp://a')).toBe('')
  })
  it('names a link by its file only when the file says something', () => {
    expect(linkName('http://tv.example.com:8080/sports_hd.m3u')).toBe('sports hd · tv.example.com')
    expect(linkName('http://127.0.0.1:47123/list.m3u')).toBe('127.0.0.1')
    expect(linkName('http://host.tld/get.php?username=a&password=b')).toBe('host.tld')
  })
  it('names files, Xtream logins and portals', () => {
    expect(fileName('C:\\TV\\My list.m3u8')).toBe('My list')
    expect(xtreamName('http://host.tld:8080', 'bob')).toBe('bob @ host.tld')
    expect(stalkerName('http://p.tld/c/', '00:1a:79:00:00:01')).toBe('p.tld · 00:1A:79:00:00:01')
  })
})

describe('initials', () => {
  it('takes the first letters of two words', () => {
    expect(initials('Sports Pack')).toBe('SP')
    expect(initials('user @ tv.example.com')).toBe('UT')
  })
  it('takes the first two characters otherwise', () => {
    expect(initials('127.0.0.1:47123')).toBe('12')
    expect(initials('Kanal')).toBe('KA')
    expect(initials('')).toBe('?')
  })
  it('numbers a name another playlist already has', () => {
    expect(uniqueName('News', ['Sports'])).toBe('News')
    expect(uniqueName('127.0.0.1', ['127.0.0.1'])).toBe('127.0.0.1 2')
    expect(uniqueName('News', ['news', 'News 2'])).toBe('News 3')
  })
  it('says where a playlist comes from, without passwords', () => {
    expect(sourceHint('http://127.0.0.1:47123/list.m3u')).toBe('list.m3u · 127.0.0.1:47123')
    expect(sourceHint('http://h.tld:8080/get.php?username=bob&password=secret')).toBe(
      'bob @ h.tld:8080'
    )
    expect(sourceHint('http://h.tld/get.php?username=bob&password=secret#m3u')).toBe(
      'get.php?username=…&password=… · h.tld'
    )
    expect(sourceHint('http://127.0.0.1:47123/slow.m3u?v=7')).toBe('slow.m3u?v=7 · 127.0.0.1:47123')
    expect(sourceHint('http://h.tld/x.m3u?token=abc&type=m3u_plus')).toBe(
      'x.m3u?token=…&type=m3u_plus · h.tld'
    )
    expect(sourceHint('http://p.tld/c/ 00:1a:79:00:00:01')).toBe('p.tld · 00:1A:79:00:00:01')
    expect(sourceHint('C:\\TV\\My list.m3u8')).toBe('My list.m3u8')
    expect(sourceHint('/home/me/tv.m3u')).toBe('tv.m3u')
    expect(sourceHint('#EXTM3U\n#EXTINF:-1,A\nhttp://a')).toBe('Pasted text')
    expect(sourceHint('http://host.tld')).toBe('host.tld')
  })
})
