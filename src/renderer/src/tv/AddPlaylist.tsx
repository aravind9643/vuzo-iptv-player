import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ClipboardPaste, Eye, EyeOff, FolderOpen, Globe, Radio, Server, X } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { spring } from '../components/ui'
import { forgetSource, openSource, player, renameSource, usePlayer } from '../lib/player'

type Kind = 'm3u' | 'xtream' | 'stalker'
type M3uMode = 'url' | 'file' | 'text'
const MAC = /^([0-9A-F]{2}[:-]){5}[0-9A-F]{2}$/i
const CARDS: { kind: Kind; mode?: M3uMode; label: string; sub: string; icon: typeof Globe }[] = [
  { kind: 'm3u', mode: 'url', label: 'Playlist link', sub: 'An M3U or M3U8 address from your provider', icon: Globe },
  { kind: 'xtream', label: 'Xtream Codes', sub: 'Server, username and password', icon: Server },
  { kind: 'stalker', label: 'Stalker portal', sub: 'Portal address and a MAC address', icon: Radio },
  { kind: 'm3u', mode: 'file', label: 'File on this PC', sub: 'Open a .m3u or .m3u8 file', icon: FolderOpen },
  { kind: 'm3u', mode: 'text', label: 'Paste a playlist', sub: 'Paste the playlist text itself', icon: ClipboardPaste }
]
const isUrl = (s: string): boolean => /^https?:\/\/[^\s/]+/i.test(s.trim())

/** Add playlist dialog: M3U (URL / file / text), Xtream Codes, Stalker portal. */
export function AddPlaylist(): React.JSX.Element {
  const adding = usePlayer((s) => s.adding)
  return <AnimatePresence>{adding && <Dialog key="add" edit={adding.edit} />}</AnimatePresence>
}

function Dialog({ edit }: { edit?: { source: string; title: string; kind: Kind } }): React.JSX.Element {
  const [kind, setKind] = useState<Kind>(edit?.kind ?? 'm3u')
  const [mode, setMode] = useState<M3uMode>('url')
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [file, setFile] = useState('')
  const [server, setServer] = useState('')
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [show, setShow] = useState(false)
  const [mac, setMac] = useState('')
  const [title, setTitle] = useState(edit?.title ?? '')
  const [chosen, setChosen] = useState(!!edit)
  const close = (): void => player.set({ adding: null })
  useEffect(() => {
    const f = (e: KeyboardEvent): void => void (e.key === 'Escape' && close())
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  const source = ((): string => {
    if (kind === 'xtream') {
      if (!isUrl(server) || !user.trim() || !pass.trim()) return ''
      return `${server.trim().replace(/\/+$/, '')}/get.php?username=${encodeURIComponent(user.trim())}&password=${encodeURIComponent(pass.trim())}&type=m3u_plus`
    }
    if (kind === 'stalker') return isUrl(server) && MAC.test(mac.trim()) ? `${server.trim()} ${mac.trim().toUpperCase()}` : ''
    if (mode === 'url') return isUrl(url) ? url.trim() : ''
    if (mode === 'file') return file
    return /#EXTINF|https?:\/\//i.test(text) ? text : ''
  })()
  const valid = edit ? !!title.trim() : !!source

  const submit = (): void => {
    if (!valid) return
    close()
    if (edit) return renameSource(edit.source, title.trim())
    void openSource(source, false, title.trim() || undefined)
  }

  return (
    <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-black/55 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <motion.form
        onSubmit={(e) => (e.preventDefault(), submit())}
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.97 }}
        transition={spring}
        className="solid w-[600px] max-w-[92vw] overflow-hidden rounded-2xl shadow-[0_30px_80px_-20px_rgba(0,0,0,.8)]"
      >
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <div>
            <h2 className="text-[19px] font-semibold tracking-tight">{edit ? 'Edit playlist' : chosen ? CARDS.find((c) => c.kind === kind && (!c.mode || c.mode === mode))?.label : 'Add a playlist'}</h2>
            {!edit && !chosen && <p className="mt-0.5 text-[12.5px] text-faint">Where are your channels coming from?</p>}
          </div>
          <button type="button" onClick={close} className="rounded-lg p-1.5 text-faint hover:bg-panel2 hover:text-[var(--text)]"><X size={17} /></button>
        </div>

        {!chosen ? (
          <div className="grid grid-cols-2 gap-3 px-6 pb-6 pt-3">
            {CARDS.map((c, n) => (
              <motion.button type="button" key={c.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: n * 0.04 }} whileHover={{ y: -3 }}
                onClick={() => { setKind(c.kind); if (c.mode) setMode(c.mode); setChosen(true) }}
                className={clsx('group flex items-start gap-3.5 rounded-2xl bg-panel2 p-4 text-left ring-1 ring-line transition-colors hover:ring-[var(--accent)]/50', n === 0 && 'col-span-2')}>
                <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-gradient-to-br from-brand-1/25 to-brand-2/20 text-[var(--accent)] transition-transform group-hover:scale-110"><c.icon size={19} /></span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold">{c.label}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-faint">{c.sub}</span>
                </span>
              </motion.button>
            ))}
          </div>
        ) : (
        <div className="space-y-4 px-6 py-5">
          {!edit && kind === 'm3u' && (
            <>
              {mode === 'url' && <Field label="Playlist URL (m3u, m3u8)" required value={url} set={setUrl} placeholder="https://example.com/playlist.m3u" autoFocus error={url && !isUrl(url) ? 'Enter a valid http(s) URL' : ''} />}
              {mode === 'file' && (
                <button type="button" onClick={async () => { const p = await window.api.player.pickM3u(); if (p) { setFile(p); if (!title) setTitle(p.split(/[\\/]/).pop()!.replace(/\.m3u8?$/i, '')) } }}
                  className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line px-4 py-8 text-center transition-colors hover:border-[var(--accent)]/60 hover:bg-panel2">
                  <FolderOpen size={26} className="text-[var(--accent)]" />
                  <span className="text-[13px] font-medium">{file ? file.split(/[\\/]/).pop() : 'Choose a playlist file'}</span>
                  <span className="text-[11.5px] text-faint">{file || '.m3u or .m3u8 from this computer'}</span>
                </button>
              )}
              {mode === 'text' && (
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-muted">Playlist text<span className="text-bad"> *</span></span>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} placeholder={'#EXTM3U\n#EXTINF:-1 tvg-id="" group-title="News",Channel\nhttp://…'} className="w-full resize-none rounded-xl bg-panel2 px-3 py-2.5 font-mono text-[12px] outline-none ring-1 ring-line focus:ring-[var(--accent)]/70" />
                </label>
              )}
            </>
          )}
          {!edit && kind === 'xtream' && (
            <>
              <Field label="Server URL" required value={server} set={setServer} placeholder="http://server.tld:8080" autoFocus error={server && !isUrl(server) ? 'Enter a valid http(s) URL' : ''} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Username" required value={user} set={setUser} />
                <Field label="Password" required value={pass} set={setPass} type={show ? 'text' : 'password'}
                  suffix={<button type="button" onClick={() => setShow(!show)} className="text-faint hover:text-muted">{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>} />
              </div>
            </>
          )}
          {!edit && kind === 'stalker' && (
            <>
              <Field label="Portal URL" required value={server} set={setServer} placeholder="http://portal.tld/stalker_portal/c/" autoFocus error={server && !isUrl(server) ? 'Enter a valid http(s) URL' : ''} />
              <Field label="MAC address" required value={mac} set={setMac} placeholder="00:1A:79:XX:XX:XX" error={mac && !MAC.test(mac.trim()) ? 'Format: 00:1A:79:12:34:56' : ''} />
            </>
          )}
          <Field label="Playlist title" value={title} set={setTitle} placeholder={edit ? '' : 'Optional — taken from the playlist if empty'} autoFocus={!!edit} required={!!edit} />
        </div>

        )}
        {chosen && <div className="flex items-center gap-2 border-t border-line px-6 py-4">
          {!edit && <button type="button" onClick={() => setChosen(false)} className="inline-flex items-center gap-1 rounded-xl px-2 py-2 text-[13px] font-medium text-muted hover:text-[var(--text)]"><ChevronLeft size={15} /> Back</button>}
          {edit && (
            <button type="button" onClick={() => { if (confirm(`Remove “${edit.title}”?`)) { forgetSource(edit.source); close() } }} className="rounded-xl px-3 py-2 text-[13px] font-medium text-bad hover:bg-bad/10">Remove</button>
          )}
          <div className="flex-1" />
          <button type="button" onClick={close} className="rounded-xl px-4 py-2 text-[13px] font-medium text-muted hover:bg-panel2 hover:text-[var(--text)]">Cancel</button>
          <motion.button whileTap={{ scale: 0.96 }} disabled={!valid} className="rounded-xl bg-[var(--accent)] px-5 py-2 text-[13px] font-semibold text-[#1b0d06] transition-opacity disabled:cursor-not-allowed disabled:opacity-40">
            {edit ? 'Save' : 'Add playlist'}
          </motion.button>
        </div>}
      </motion.form>
    </motion.div>
  )
}

function Field(p: { label: string; value: string; set: (v: string) => void; placeholder?: string; required?: boolean; type?: string; autoFocus?: boolean; error?: string; suffix?: React.ReactNode }): React.JSX.Element {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-medium text-muted">{p.label}{p.required && <span className="text-bad"> *</span>}</span>
      <span className={clsx('flex items-center gap-2 rounded-xl bg-panel2 px-3 ring-1 transition-shadow focus-within:ring-[var(--accent)]/70', p.error ? 'ring-bad/60' : 'ring-line')}>
        <input value={p.value} onChange={(e) => p.set(e.target.value)} type={p.type ?? 'text'} placeholder={p.placeholder} autoFocus={p.autoFocus} spellCheck={false} className="h-10 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint" />
        {p.suffix}
      </span>
      {p.error && <span className="mt-1 block text-[11.5px] text-bad">{p.error}</span>}
    </label>
  )
}
