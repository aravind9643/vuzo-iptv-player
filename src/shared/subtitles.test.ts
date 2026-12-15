import { describe, expect, it } from 'vitest'
import { parseSubtitles } from './subtitles'

describe('parseSubtitles', () => {
  it('reads SubRip with commas and Windows line ends', () => {
    const srt =
      '\uFEFF1\r\n00:00:01,500 --> 00:00:03,000\r\nHello\r\nthere\r\n\r\n2\r\n00:01:02,000 --> 00:01:04,250\r\n<i>Bye</i>\r\n'
    expect(parseSubtitles(srt)).toEqual([
      { start: 1.5, end: 3, text: 'Hello\nthere' },
      { start: 62, end: 64.25, text: '<i>Bye</i>' }
    ])
  })

  it('reads WebVTT with a header, cue ids, short times and settings', () => {
    const vtt =
      'WEBVTT\n\nNOTE made by hand\n\nintro\n00:05.000 --> 00:07.5 line:90%\nFirst\n\n01:00:00.000 --> 01:00:02.000\nLast'
    expect(parseSubtitles(vtt)).toEqual([
      { start: 5, end: 7.5, text: 'First' },
      { start: 3600, end: 3602, text: 'Last' }
    ])
  })

  it('drops other tags and SSA positioning but keeps b, i and u', () => {
    const srt =
      '1\n00:00:01,000 --> 00:00:02,000\n{\\an8}<font color="#ff0">Up</font> <b>top</b> <u>x</u>'
    expect(parseSubtitles(srt)[0].text).toBe('Up <b>top</b> <u>x</u>')
  })

  it('skips empty cues and ones that end before they start', () => {
    const srt =
      '1\n00:00:05,000 --> 00:00:04,000\nBackwards\n\n2\n00:00:06,000 --> 00:00:07,000\n\n'
    expect(parseSubtitles(srt)).toEqual([])
  })
})
