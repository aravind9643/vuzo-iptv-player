/** One subtitle on screen from `start` to `end` (seconds). */
export interface Cue {
  start: number
  end: number
  text: string
}

const TIME =
  /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/

const seconds = (h: string | undefined, m: string, s: string, ms: string): number =>
  Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000

/**
 * Read a SubRip (.srt) or WebVTT (.vtt) file. Keeps <b>, <i> and <u>; drops other tags, colours and
 * SSA positioning like {\an8}. Blocks without a time line (headers, notes, styles) are skipped.
 */
export function parseSubtitles(text: string): Cue[] {
  const out: Cue[] = []
  const blocks = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
  for (const block of blocks) {
    const lines = block.split('\n')
    const at = lines.findIndex((l) => TIME.test(l))
    if (at < 0) continue
    const m = TIME.exec(lines[at])!
    const start = seconds(m[1], m[2], m[3], m[4])
    const end = seconds(m[5], m[6], m[7], m[8])
    const body = lines
      .slice(at + 1)
      .join('\n')
      .replace(/\{\\[^}]*\}/g, '')
      .replace(/<(?!\/?[biu]>)[^>]*>/gi, '')
      .trim()
    if (body && end > start) out.push({ start, end, text: body })
  }
  return out
}
