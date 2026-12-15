import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronLeft,
  CircleAlert,
  CircleCheck,
  ClipboardPaste,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Lock,
  PlugZap,
  RefreshCw
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { detect } from '../../../shared/detect'
import { fileName, linkName, ownName, stalkerName, xtreamName } from '../../../shared/playlistName'
import { Button, Modal, ModalHeader, Spinner } from '../components/ui'
import { setSettings, settings, useSettings } from '../lib/settings'
import {
  removeSource,
  openSource,
  player,
  renameSource,
  replaceSource,
  usePlayer,
  type Saved
} from '../lib/player'
import {
  accountLine,
  ADD_TYPES,
  formatMac,
  hostOf,
  isFilePath,
  isPlain,
  isUrl,
  MAC,
  origin,
  PLAIN,
  sizeText,
  sourceKey,
  stepOf,
  textStats,
  withScheme,
  xtreamSource,
  type AddStep
} from './addSources'

type Adding = NonNullable<ReturnType<typeof player.get>['adding']>

/** Add playlist dialog: a link (any kind), an Xtream login, a Stalker portal, a file or text. */
export function AddPlaylist(): React.JSX.Element {
  const adding = usePlayer((s) => s.adding)
  // keep the last form on screen while the dialog closes; a new opening starts a new form
  const [shown, setShown] = useState<{ a: Adding; n: number } | null>(null)
  if (adding && adding !== shown?.a) setShown({ a: adding, n: (shown?.n ?? 0) + 1 })
  const close = (): void => player.set({ adding: null })
  return (
    <Modal open={!!adding} onClose={close} width={600}>
      {shown && <AddForm key={shown.n} adding={shown.a} onClose={close} />}
    </Modal>
  )
}

interface FileInfo {
  path: string
  size?: number
  entries?: number | null
  title?: string
  error?: string
}

/** The form fields a saved playlist is made of, for editing it */
function fieldsOf(s: Saved): {
  step: AddStep
  link?: string
  plain?: boolean
  server?: string
  user?: string
  pass?: string
  portal?: string
  mac?: string
  path?: string
  text?: string
} {
  const src = s.source.trim()
  if (s.kind === 'xtream') {
    const d = detect(src)
    return { step: 'xtream', server: origin(d.url), user: d.user, pass: d.pass }
  }
  if (s.kind === 'stalker') {
    const d = detect(src)
    return { step: 'stalker', portal: d.url, mac: d.mac }
  }
  if (src.includes('\n')) return { step: 'text', text: s.source }
  if (isFilePath(src)) return { step: 'file', path: src }
  if (isPlain(src)) return { step: 'link', link: src.slice(0, -PLAIN.length), plain: true }
  return { step: 'link', link: src }
}

function AddForm({ adding, onClose }: { adding: Adding; onClose: () => void }): React.JSX.Element {
  const edit = adding.edit
  const init: ReturnType<typeof fieldsOf> = edit
    ? fieldsOf(edit)
    : adding.path
      ? { step: 'file' as AddStep, path: adding.path }
      : { step: adding.link ? 'link' : stepOf(adding.kind, adding.mode), link: adding.link }
  const sources = usePlayer((s) => s.sources)
  const [step, setStep] = useState<AddStep>(init.step as AddStep)
  // each way of adding keeps its own fields
  const [link, setLink] = useState(init.link ?? '')
  const [plain, setPlain] = useState(!!init.plain)
  const [server, setServer] = useState(init.server ?? '')
  const [user, setUser] = useState(init.user ?? '')
  const [pass, setPass] = useState(init.pass ?? '')
  const [showPw, setShowPw] = useState(false)
  const [portal, setPortal] = useState(init.portal ?? '')
  const [mac, setMac] = useState(init.mac ?? '')
  const [linkMac, setLinkMac] = useState('')
  const [file, setFile] = useState<FileInfo | null>(init.path ? { path: init.path } : null)
  const [text, setText] = useState(init.text ?? '')
  const [title, setTitle] = useState(edit?.title ?? '')
  // errors show once a field is left, or after Add was pressed
  const [touched, setTouched] = useState<Set<string>>(new Set())
  const [tried, setTried] = useState(false)
  const [test, setTest] = useState<{ for: string; ok?: boolean; text?: string } | null>(null)
  const [drag, setDrag] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const touch = (k: string) => (): void => setTouched((t) => new Set(t).add(k))
  const shows = (k: string): boolean => tried || touched.has(k)

  /* ---------- what the link is ---------- */
  const url = withScheme(link)
  const d = useMemo(() => (isUrl(url) ? detect(url) : null), [url])
  const xtLink = !!d && d.kind === 'xtream' && !!d.user && !!d.pass
  const linkAs: 'm3u' | 'xtream' | 'stalker' = !d
    ? 'm3u'
    : xtLink && !plain
      ? 'xtream'
      : d.kind === 'stalker'
        ? 'stalker'
        : 'm3u'
  const linkPortalMac = d?.mac || formatMac(linkMac)

  /* ---------- the source each step adds, and what is missing ---------- */
  const srv = withScheme(server)
  const ptl = withScheme(portal)
  const errors: Record<string, string> = {}
  let source = ''
  let suggest = ''
  let account:
    { server: string; user: string; pass: string } | { portal: string; mac: string } | null = null
  if (step === 'link') {
    if (!link.trim()) errors.link = 'Paste the link your provider gave you'
    else if (!d) errors.link = 'This isn’t a web address. It should start with http:// or https://'
    else if (linkAs === 'xtream') {
      source = xtreamSource(origin(d.url), d.user!, d.pass!)
      suggest = xtreamName(d.url, d.user!)
      account = { server: origin(d.url), user: d.user!, pass: d.pass! }
    } else if (linkAs === 'stalker') {
      if (!MAC.test(linkPortalMac)) errors.linkMac = 'Add the MAC address, like 00:1A:79:12:34:56'
      else {
        source = `${d.url} ${linkPortalMac}`
        account = { portal: d.url, mac: linkPortalMac }
      }
      suggest = linkPortalMac ? stalkerName(d.url, linkPortalMac) : hostOf(d.url)
    } else {
      source = xtLink ? `${url}${PLAIN}` : url
      suggest = linkName(url)
    }
  } else if (step === 'xtream') {
    if (!server.trim()) errors.server = 'Enter the server address'
    else if (!isUrl(srv)) errors.server = 'This isn’t a web address, like http://server.tld:8080'
    if (!user.trim()) errors.user = 'Enter the username'
    if (!pass.trim()) errors.pass = 'Enter the password'
    if (!errors.server && !errors.user && !errors.pass) {
      source = xtreamSource(srv, user, pass)
      account = { server: origin(srv), user: user.trim(), pass: pass.trim() }
    }
    if (isUrl(srv) && user.trim()) suggest = xtreamName(srv, user.trim())
  } else if (step === 'stalker') {
    if (!portal.trim()) errors.portal = 'Enter the portal address'
    else if (!isUrl(ptl)) errors.portal = 'This isn’t a web address, like http://portal.tld/c/'
    if (!MAC.test(mac)) errors.mac = 'Enter the MAC address, like 00:1A:79:12:34:56'
    if (!errors.portal && !errors.mac) {
      source = `${ptl} ${mac}`
      account = { portal: ptl, mac }
    }
    if (isUrl(ptl)) suggest = MAC.test(mac) ? stalkerName(ptl, mac) : hostOf(ptl)
  } else if (step === 'file') {
    if (!file) errors.file = 'Choose a playlist file'
    else if (file.error) errors.file = file.error
    else source = file.path
    if (file) suggest = file.title || fileName(file.path)
  } else {
    const st = textStats(text)
    if (!text.trim()) errors.text = 'Paste the playlist text'
    else if (!st.entries && !/https?:\/\//i.test(text))
      errors.text = 'No channels in this text. A playlist has #EXTINF lines followed by links'
    else source = text
    suggest = ownName(text) || 'Pasted playlist'
  }
  if (edit && !title.trim()) errors.title = 'Give the playlist a name'
  const key = sourceKey(source)
  const dup = key
    ? sources.find((s) => s.source !== edit?.source && sourceKey(s.source) === key)
    : undefined
  if (edit && dup) errors.dup = `“${dup.title}” already uses this address`
  const valid = !!source && !Object.keys(errors).length
  // an edit that loads the same thing (same address and login) only renames
  const unchanged =
    !!edit &&
    !!source &&
    (source === edit.source ||
      (!source.includes('\n') &&
        sourceKey(source) === sourceKey(edit.source) &&
        detect(source).pass === detect(edit.source).pass))

  /* ---------- a quick test of a login, without saving it as a check ---------- */
  const tested = test && test.for === source ? test : null
  const runTest = async (): Promise<void> => {
    if (!account) return
    const at = source
    setTest({ for: at })
    const info =
      'user' in account
        ? await window.api.xtreamInfo({ ...account, save: false })
        : await window.api.stalkerInfo({ ...account, save: false })
    setTest((t) => (t?.for === at ? { for: at, ...accountLine(info) } : t))
  }

  /* ---------- files: chosen or dropped ---------- */
  const takeFile = async (path: string): Promise<void> => {
    setStep('file')
    setFile({ path })
    const info = await window.api.player.fileInfo(path)
    setFile((f) => (f?.path === path ? { path, ...info } : f))
  }
  // the file of a playlist being edited: read what it holds now
  const editPath = init.path
  useEffect(() => {
    if (!editPath) return
    void window.api.player
      .fileInfo(editPath)
      .then((info) => setFile((f) => (f?.path === editPath ? { path: editPath, ...info } : f)))
  }, [editPath])
  const pick = async (): Promise<void> => {
    const p = await window.api.player.pickM3u()
    if (p) void takeFile(p)
  }
  const onDrop = (e: React.DragEvent): void => {
    e.preventDefault()
    setDrag(false)
    const f = e.dataTransfer.files[0]
    if (!f) return
    const path = window.api.player.pathOf(f)
    if (/\.m3u8?$/i.test(path)) void takeFile(path)
    else
      void f.text().then((t) => {
        setStep('text')
        setText(t)
      })
  }

  const go = (s: AddStep): void => {
    setStep(s)
    setTried(false)
    setTouched(new Set())
  }
  /* ---------- the playlist's own programme guide (edit only) ---------- */
  const gkey = edit?.key
  const overrides = useSettings((x) => x.epgOverride)
  const openLib = usePlayer((x) => x.lib)
  const [guide, setGuide] = useState((gkey && overrides[gkey]) || '')
  const fromList = openLib?.key === gkey && !overrides[gkey!] ? openLib?.epgUrl : ''
  const guideChanged = !!gkey && guide.trim() !== (overrides[gkey] ?? '')
  const saveGuide = (): void => {
    if (!gkey || !guideChanged) return
    const o = { ...settings.get().epgOverride }
    if (guide.trim()) o[gkey] = guide.trim()
    else delete o[gkey]
    setSettings({ epgOverride: o })
  }

  const submit = (): void => {
    if (dup && !edit) {
      onClose()
      return void openSource(dup.source)
    }
    if (!valid) {
      setTried(true)
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      )
      return
    }
    onClose()
    const name = title.trim()
    if (edit) {
      saveGuide()
      if (!unchanged) return replaceSource(edit.source, source, name)
      renameSource(edit.source, name)
      // a new guide for the playlist on screen: open it again to use it
      if (guideChanged && player.get().source === edit.source) void openSource(edit.source)
      return
    }
    void openSource(source, false, name || undefined)
  }

  const T = ADD_TYPES.find((t) => t.step === step)!
  const login = step === 'xtream' || step === 'stalker' || (step === 'link' && !!account)

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => (e.preventDefault(), submit())}
      onDragEnter={(e) => (e.preventDefault(), setDrag(true))}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDrag(false)}
      onDrop={onDrop}
      className="relative flex min-h-0 flex-col"
    >
      <ModalHeader
        title={edit ? 'Edit playlist' : step === 'link' ? 'Add a playlist' : T.label}
        sub={
          edit
            ? edit.title
            : step === 'link'
              ? 'Paste the link your provider gave you.'
              : step === 'file'
                ? 'Choose or drop a .m3u or .m3u8 file.'
                : undefined
        }
        onClose={onClose}
      />

      <div className="thin-scroll min-h-0 space-y-4 overflow-y-auto px-6 py-5">
        {step === 'link' && (
          <>
            <Field
              label="Playlist link"
              value={link}
              set={(v) => {
                setLink(v)
                setPlain(false)
              }}
              onBlur={touch('link')}
              placeholder="http://provider.tld/get.php?username=…&password=…"
              autoFocus={!edit}
              mono
              error={shows('link') ? errors.link : ''}
            />
            {d && (
              <div className="-mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px]">
                <span className="text-muted">Detected:</span>
                <span className="font-medium">
                  {linkAs === 'xtream'
                    ? `Xtream Codes login (user ${d.user} on ${hostOf(d.url)})`
                    : linkAs === 'stalker'
                      ? `Stalker portal${d.mac ? ` with MAC ${d.mac}` : ''}`
                      : xtLink
                        ? 'M3U playlist, read as a plain link'
                        : 'M3U playlist'}
                </span>
                {xtLink && (
                  <button
                    type="button"
                    onClick={() => setPlain(!plain)}
                    className="text-accent font-medium hover:underline"
                  >
                    {plain ? 'Use as an Xtream login' : 'Use as a plain link instead'}
                  </button>
                )}
              </div>
            )}
            {linkAs === 'stalker' && !d?.mac && (
              <Field
                label="MAC address"
                value={linkMac}
                set={(v) => setLinkMac(formatMac(v))}
                onBlur={touch('linkMac')}
                placeholder="e.g. 00:1A:79:12:34:56"
                mono
                error={shows('linkMac') ? errors.linkMac : ''}
              />
            )}
          </>
        )}

        {step === 'xtream' && (
          <>
            <Field
              label="Server"
              value={server}
              set={setServer}
              onBlur={touch('server')}
              placeholder="http://server.tld:8080"
              autoFocus={!edit}
              error={shows('server') ? errors.server : ''}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Username"
                value={user}
                set={setUser}
                onBlur={touch('user')}
                error={shows('user') ? errors.user : ''}
              />
              <Field
                label="Password"
                value={pass}
                set={setPass}
                onBlur={touch('pass')}
                type={showPw ? 'text' : 'password'}
                error={shows('pass') ? errors.pass : ''}
                suffix={
                  <button
                    type="button"
                    title={showPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPw(!showPw)}
                    className="grid h-7 w-7 place-items-center rounded-md text-faint hover:text-[var(--text)]"
                  >
                    {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                }
              />
            </div>
          </>
        )}

        {step === 'stalker' && (
          <>
            <Field
              label="Portal address"
              value={portal}
              set={setPortal}
              onBlur={touch('portal')}
              placeholder="http://portal.tld/stalker_portal/c/"
              autoFocus={!edit}
              error={shows('portal') ? errors.portal : ''}
            />
            <Field
              label="MAC address"
              value={mac}
              set={(v) => setMac(formatMac(v))}
              onBlur={touch('mac')}
              placeholder="e.g. 00:1A:79:12:34:56"
              mono
              error={shows('mac') ? errors.mac : ''}
            />
          </>
        )}

        {step === 'file' &&
          (file ? (
            <div
              className={clsx(
                'flex items-center gap-3 rounded-xl border px-3.5 py-3',
                errors.file && shows('file') ? 'border-bad/60' : 'border-line'
              )}
            >
              <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-[var(--surface-2)] text-muted">
                <FileText size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-medium" title={file.path}>
                  {file.path.split(/[\\/]/).pop()}
                </div>
                <div className="truncate text-[12px] text-muted">
                  {file.error ? (
                    <span className="text-bad">{file.error}</span>
                  ) : file.size == null ? (
                    'Reading…'
                  ) : (
                    [
                      sizeText(file.size),
                      file.entries != null && `${file.entries.toLocaleString()} entries`,
                      file.title && `named “${file.title}”`
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  )}
                </div>
              </div>
              <Button size="sm" onClick={() => void pick()}>
                Change
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void pick()}
              aria-invalid={!!errors.file && shows('file')}
              className={clsx(
                'flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-9 text-center transition-colors hover:bg-[var(--surface-2)]',
                errors.file && shows('file') ? 'border-bad/60' : 'border-[var(--line-2)]'
              )}
            >
              <FolderOpen size={24} className="text-muted" />
              <span className="text-[13.5px] font-medium">Choose a playlist file</span>
              <span className="text-[12px] text-faint">or drop it here · .m3u or .m3u8</span>
            </button>
          ))}

        {step === 'text' && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[12px] font-medium text-muted">Playlist text</span>
              <button
                type="button"
                onClick={() =>
                  void navigator.clipboard
                    .readText()
                    .then((t) => t && setText(t))
                    .catch(() => {})
                }
                className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] font-medium text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                <ClipboardPaste size={13} /> Paste from clipboard
              </button>
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={touch('text')}
              autoFocus={!edit}
              rows={8}
              spellCheck={false}
              aria-invalid={!!errors.text && shows('text')}
              placeholder={'#EXTM3U\n#EXTINF:-1 group-title="News",Channel name\nhttp://…'}
              className={clsx(
                'field mono w-full resize-none px-3 py-2.5 text-[12px] placeholder:text-faint placeholder:opacity-70',
                errors.text && shows('text') && 'border-bad/60'
              )}
            />
            <div className="mt-1 text-[12px]">
              {errors.text && shows('text') ? (
                <span className="text-bad">{errors.text}</span>
              ) : text.trim() ? (
                <span className="text-muted">
                  {(() => {
                    const st = textStats(text)
                    return `${st.entries.toLocaleString()} ${st.entries === 1 ? 'channel' : 'channels'}${
                      st.groups ? ` in ${st.groups} ${st.groups === 1 ? 'group' : 'groups'}` : ''
                    }`
                  })()}
                </span>
              ) : null}
            </div>
          </div>
        )}

        {/* a login can be tried before it is added */}
        {account && (
          <div className="flex min-h-8 flex-wrap items-center gap-2.5">
            <Button
              size="sm"
              icon={tested && !tested.text ? <Spinner /> : <PlugZap size={14} />}
              disabled={!!tested && !tested.text}
              onClick={() => void runTest()}
            >
              {tested?.text ? 'Test again' : 'Test connection'}
            </Button>
            <AnimatePresence mode="wait">
              {tested?.text && (
                <motion.span
                  key={tested.text}
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={clsx(
                    'flex min-w-0 flex-1 items-center gap-1.5 text-[12.5px]',
                    tested.ok ? 'text-[var(--text)]' : 'text-bad'
                  )}
                >
                  {tested.ok ? (
                    <CircleCheck size={14} className="flex-none text-ok" />
                  ) : (
                    <CircleAlert size={14} className="flex-none" />
                  )}
                  <span className="min-w-0">{tested.text}</span>
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        )}

        {dup && (
          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-[var(--surface-2)] px-3.5 py-2.5 text-[12.5px]">
            <CircleAlert size={15} className="mt-px flex-none text-muted" />
            <span className="min-w-0 flex-1">
              {edit ? (
                <>
                  <b className="font-semibold">“{dup.title}”</b> already uses this address.
                </>
              ) : (
                <>
                  You already have this playlist as <b className="font-semibold">“{dup.title}”</b>.
                </>
              )}
            </span>
          </div>
        )}

        {(edit || !dup) && (
          <Field
            label={edit ? 'Name' : 'Name (optional)'}
            value={title}
            set={setTitle}
            onBlur={touch('title')}
            placeholder={suggest || 'A name for this playlist'}
            autoFocus={!!edit && adding.focus !== 'guide'}
            error={shows('title') ? errors.title : ''}
          />
        )}

        {edit && (
          <div>
            <Field
              label="Programme guide (optional)"
              value={guide}
              set={setGuide}
              autoFocus={adding.focus === 'guide'}
              disabled={!gkey}
              placeholder={
                !gkey
                  ? 'Open this playlist once to set its guide'
                  : fromList
                    ? `From the playlist: ${fromList.replace(/password=[^&]+/, 'password=•••')}`
                    : 'From the playlist, if it has one'
              }
              mono={!!guide}
              suffix={
                gkey ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      const f = await window.api.player.pickXmltv()
                      if (f) setGuide(f)
                    }}
                  >
                    Choose a file…
                  </Button>
                ) : undefined
              }
            />
            <p className="mt-1 text-[12px] text-faint">
              An XMLTV link (.xml or .xml.gz) or a file. Leave empty to use the playlist’s own.
            </p>
          </div>
        )}

        {login && (
          <p className="flex items-center gap-1.5 text-[12px] text-faint">
            <Lock size={12} /> Logins are saved only on this computer.
          </p>
        )}

        {!edit && step === 'link' && (
          <div className="border-t border-line pt-4">
            <div className="mb-2 text-[12px] text-muted">Or add another way</div>
            <div className="flex flex-wrap gap-1.5">
              {ADD_TYPES.filter((t) => t.step !== 'link').map((t) => (
                <button
                  key={t.step}
                  type="button"
                  onClick={() => go(t.step)}
                  title={t.sub}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[12.5px] text-muted hover:border-[var(--line-2)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                >
                  <t.icon size={14} /> {t.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-line px-6 py-4">
        {!edit && step !== 'link' && (
          <Button variant="ghost" icon={<ChevronLeft size={15} />} onClick={() => go('link')}>
            Back
          </Button>
        )}
        {edit && (
          <Button
            variant="danger"
            onClick={() => void removeSource(edit).then((gone) => gone && onClose())}
          >
            Remove
          </Button>
        )}
        <div className="flex-1" />
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          icon={edit && source && !unchanged ? <RefreshCw size={14} /> : undefined}
        >
          {dup && !edit
            ? 'Open it'
            : edit
              ? source && !unchanged
                ? 'Save and reload'
                : 'Save'
              : 'Add playlist'}
        </Button>
      </div>

      {/* a file dragged over the dialog */}
      <AnimatePresence>
        {drag && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-2 grid place-items-center rounded-xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg)]/90 text-[14px] font-medium"
          >
            Drop the playlist file to add it
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  )
}

function Field(p: {
  label: string
  value: string
  set: (v: string) => void
  onBlur?: () => void
  placeholder?: string
  type?: string
  autoFocus?: boolean
  disabled?: boolean
  error?: string
  mono?: boolean
  suffix?: React.ReactNode
}): React.JSX.Element {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-medium text-muted">{p.label}</span>
      <span
        className={clsx('field flex items-center gap-2 pl-3 pr-1.5', p.error && 'border-bad/60')}
      >
        <input
          value={p.value}
          onChange={(e) => p.set(e.target.value)}
          onBlur={p.onBlur}
          type={p.type ?? 'text'}
          placeholder={p.placeholder}
          autoFocus={p.autoFocus}
          disabled={p.disabled}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!!p.error}
          className={clsx(
            'h-10 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint placeholder:opacity-70',
            p.mono && 'mono text-[12.5px]'
          )}
        />
        {p.suffix}
      </span>
      {p.error && <span className="mt-1 block text-[12px] text-bad">{p.error}</span>}
    </label>
  )
}
