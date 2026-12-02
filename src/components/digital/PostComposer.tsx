import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, CheckSquare, Eye, ImagePlus, Loader2, PenLine, Search, Send, Share2, Square, Trash2, X } from 'lucide-react'
import { DateTimeField } from '../DateField'
import { fromInputDT, toInputDT } from '../leads/leadUtils'
import { PLATFORM, type WorkspaceDetail } from '../../lib/digital'
import { KIND, clientStepOn, getWorkflow, isVideo, libApi, mediaUrl, nextAfterWriting, postsApi, stageInfo, uploadMedia, type Library, type Media, type PostDetail, type PostKind } from '../../lib/digitalPosts'
import PostPreview, { type PreviewMedia } from './PostPreview'
import { Avatar, ErrorLine, PlatformBadge } from './ui'

/*
  Write or change a post — three parts side by side, like a scheduling tool:

    Where to post   the client's pages (search, select all)
    What to share   kind, caption (+ different wording per page), media
    How it looks    live Facebook / Instagram preview

  It covers the page only — the CRM's left menu stays visible — as three
  cards. Bottom bar (in the middle card): Save as draft · planned date ·
  Send for review. Sending it to the client is on the post itself (Head),
  after it is saved.

  On a phone the three parts stack; the preview comes last.
*/
type Item = PreviewMedia & { key: string; uploading?: boolean; error?: string }

const IG_LIMIT = 2200

export default function PostComposer({ ws, post, day, library, onClose, onSaved }: {
  ws: WorkspaceDetail
  post?: PostDetail | null
  day?: string | null          // yyyy-mm-dd from the calendar
  library?: Library | null     // "Add post" in a library: saved into it, its pages ticked
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const live = ws.accounts.filter((a) => a.status !== 'disconnected')
  const [batch] = useState(() => crypto.randomUUID())
  const [title, setTitle] = useState(post?.title ?? '')
  const [caption, setCaption] = useState(post?.caption ?? '')
  const [kind, setKind] = useState<PostKind>(post?.kind ?? 'post')
  const [accounts, setAccounts] = useState<string[]>(
    post ? post.targets.map((t) => t.account_id)
      : (library?.account_ids ?? []).filter((id) => live.some((a) => a.id === id)))
  const [overrides, setOverrides] = useState<Record<string, string>>(
    Object.fromEntries((post?.targets ?? []).filter((t) => t.caption_override).map((t) => [t.account_id, t.caption_override as string])))
  const [tab, setTab] = useState<string>('all')       // 'all' or an account id: whose caption is being edited
  const [items, setItems] = useState<Item[]>((post?.media ?? []).map((m) => ({ ...m, key: m.path })))
  const [when, setWhen] = useState(post?.scheduled_at ? toInputDT(post.scheduled_at) : day ? `${day}T11:00` : '')
  const [assignee, setAssignee] = useState(post?.assigned_to ?? '')
  // Send to the client for approval — default from Workflow settings, per post.
  const [needsClient, setNeedsClient] = useState<boolean>(post?.needs_client ?? getWorkflow().settings.require_client)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const blobs = useRef<string[]>([])
  useEffect(() => () => { (blobs.current ?? []).forEach((u) => URL.revokeObjectURL(u)) }, [])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  // Leave the CRM's left menu showing (each layout's menu is a different
  // width and can be folded), so the composer covers only the page.
  const [left, setLeft] = useState(0)
  useEffect(() => {
    const measure = () => {
      if (window.innerWidth < 1024) { setLeft(0); return }
      const side = Array.from(document.querySelectorAll('aside')).find((a) => {
        const pos = getComputedStyle(a).position
        return a.offsetWidth > 0 && pos !== 'absolute' && pos !== 'fixed' && a.getBoundingClientRect().left <= 1
      })
      setLeft(side ? Math.round(side.getBoundingClientRect().right) : 0)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const picked = live.filter((a) => accounts.includes(a.id))
  const shownAccounts = live.filter((a) => !q.trim() || `${a.name} ${a.username ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
  const allOn = live.length > 0 && live.every((a) => accounts.includes(a.id))
  const hasIg = picked.some((a) => a.platform.startsWith('instagram'))
  const uploading = items.some((i) => i.uploading)
  const isNew = !post
  const stageNow = post?.stage

  // The caption box edits the main caption, or one page's own wording.
  const editing = tab !== 'all' && accounts.includes(tab) ? tab : 'all'
  const text = editing === 'all' ? caption : overrides[editing] ?? ''
  const setText = (v: string) => (editing === 'all' ? setCaption(v) : setOverrides((o) => ({ ...o, [editing]: v })))

  function toggle(id: string) {
    setAccounts((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]))
  }

  async function addFiles(files: FileList | null) {
    if (!files?.length) return
    setError(null)
    const list = Array.from(files)
    const fresh: Item[] = list.map((f) => ({
      key: crypto.randomUUID(), path: '', mime: f.type || 'application/octet-stream', localUrl: URL.createObjectURL(f), uploading: true,
    }))
    blobs.current = [...(blobs.current ?? []), ...fresh.map((x) => x.localUrl as string)]
    if (items.length === 0 && list.length === 1 && list[0].type.startsWith('video/') && kind === 'post') setKind('reel')
    if (items.length + list.length >= 2 && kind === 'post') setKind('carousel')
    setItems((xs) => [...xs, ...fresh])
    await Promise.all(list.map(async (f, i) => {
      const key = fresh[i].key
      try {
        const m = await uploadMedia(ws.id, batch, f)
        setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...m, uploading: false } : x)))
      } catch (e) {
        setItems((xs) => xs.map((x) => (x.key === key ? { ...x, uploading: false, error: (e as Error).message } : x)))
      }
    }))
    if (fileRef.current) fileRef.current.value = ''
  }

  function move(key: string, by: number) {
    setItems((xs) => {
      const i = xs.findIndex((x) => x.key === key)
      const j = i + by
      if (i < 0 || j < 0 || j >= xs.length) return xs
      const next = [...xs]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }

  const good = items.filter((i) => !i.error && !i.uploading && i.path)
  const previewTargets = useMemo(() => picked.map((a) => ({
    platform: a.platform, name: a.name, username: a.username, picture_url: a.picture_url,
    caption: overrides[a.id]?.trim() ? overrides[a.id] : caption,
  })), [picked, overrides, caption])

  async function save(stage: 'idea' | 'writing' | 'next' | null) {
    setError(null)
    if (uploading) return setError('Wait for the upload to finish.')
    if (items.some((i) => i.error)) return setError('Remove the files that did not upload.')
    if (stage !== 'idea' && accounts.length === 0) return setError('Pick at least one page on the left.')
    setBusy(true)
    try {
      const media: Media[] = good.map(({ path, mime, size, width, height }) => ({ path, mime, size, width, height }))
      const res = await postsApi.save({
        id: post?.id ?? null, ws: ws.id, title, caption, kind,
        plannedAt: when ? fromInputDT(when) : null,
        accounts, media,
        overrides: Object.fromEntries(Object.entries(overrides).filter(([k, v]) => accounts.includes(k) && v.trim())),
        project: post?.project_id ?? null,
        assignee: assignee || null,
        stage,
        needsClient: clientStepOn() ? needsClient : null,
      })
      if (library && !post) await libApi.setPostLibrary(res.id, library.id)
      onSaved(res.id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const panel = 'flex min-h-0 flex-col rounded-2xl border border-[#262626] bg-[#141414] shadow-2xl shadow-black/60'
  const panelHead = (icon: ReactNode, label: string, extra?: ReactNode) => (
    <div className="flex items-center gap-3 px-4 pb-3 pt-4">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-orange-500/15 text-orange-400">{icon}</span>
      <h3 className="flex-1 font-semibold text-white">{label}</h3>
      {extra}
    </div>
  )
  const input = 'w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none'
  const sendable = isNew || ['idea', 'work'].includes(stageInfo(stageNow ?? 'writing').kind)
  const nextStep = nextAfterWriting(needsClient)

  return (
    <div className="fixed inset-y-0 right-0 z-50 overflow-y-auto bg-black/55 backdrop-blur-[2px] lg:overflow-hidden" style={{ left }}
      onClick={onClose} role="dialog" aria-modal="true" aria-label={isNew ? 'New post' : 'Edit post'}>
      <div className="grid min-h-full gap-4 p-2 sm:p-4 lg:h-full lg:min-h-0 lg:grid-cols-[260px_minmax(0,1fr)_340px] xl:grid-cols-[290px_minmax(0,1fr)_360px]"
        onClick={(e) => e.stopPropagation()}>
          {/* 1 — Where to post */}
          <section className={`${panel} lg:max-h-full`}>
            {panelHead(<Share2 size={17} />, 'Where to post')}
            <div className="space-y-2 px-4">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages" className={`${input} pl-8`} />
              </div>
              {live.length > 0 && (
                <button onClick={() => setAccounts(allOn ? [] : live.map((a) => a.id))}
                  className="flex items-center gap-2 py-1 text-sm text-gray-300 hover:text-white">
                  {allOn ? <CheckSquare size={16} className="text-orange-400" /> : <Square size={16} />} Select all
                  <span className="text-xs text-gray-500">({accounts.length}/{live.length})</span>
                </button>
              )}
            </div>
            <ul className="mt-2 flex-1 space-y-2 overflow-y-auto px-4 pb-4">
              {live.length === 0 && (
                <li className="rounded-lg border border-dashed border-[#2a2a2a] px-3 py-4 text-sm text-gray-500">
                  No page added for this client yet. Add one from Social profiles.
                </li>
              )}
              {shownAccounts.map((a) => {
                const on = accounts.includes(a.id)
                return (
                  <li key={a.id}>
                    <button onClick={() => toggle(a.id)}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                        on ? 'border-orange-500 bg-orange-500/10' : 'border-[#262626] bg-[#171717] hover:border-[#3a3a3a]'}`}>
                      <Avatar src={a.picture_url} platform={a.platform} name={a.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-white">{a.name}</span>
                        <span className="block truncate text-[11px] text-gray-500">
                          {PLATFORM[a.platform].label}{a.mode === 'notify' && ' · by hand'}{a.status !== 'connected' && ` · ${a.status}`}
                        </span>
                      </span>
                      {on ? <CheckSquare size={16} className="shrink-0 text-orange-400" /> : <Square size={16} className="shrink-0 text-gray-600" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          {/* 2 — What to share */}
          <section className={panel}>
            {panelHead(<PenLine size={17} />, isNew ? 'What do you want to share?' : 'Edit post',
              library && isNew ? <span className="max-w-[180px] truncate rounded-full bg-orange-500/15 px-2.5 py-1 text-[11px] text-orange-300">Into: {library.name}</span> : undefined)}
            <div className="flex-1 space-y-4 px-4 pb-4 lg:overflow-y-auto">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120}
                  placeholder="Name (only the team sees this) — e.g. Diwali offer" className={input} />
                <div className="flex rounded-lg border border-[#2a2a2a] p-0.5">
                  {(Object.keys(KIND) as PostKind[]).map((k) => (
                    <button key={k} type="button" onClick={() => setKind(k)}
                      className={`rounded-md px-3 py-1.5 text-xs ${kind === k ? 'bg-orange-500 font-semibold text-black' : 'text-gray-400 hover:text-white'}`}>
                      {KIND[k]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#2a2a2a] bg-[#171717]">
                {picked.length > 1 && (
                  <div className="flex gap-1 overflow-x-auto border-b border-[#242424] px-2 pt-2">
                    <CapTab on={editing === 'all'} onClick={() => setTab('all')}>All pages</CapTab>
                    {picked.map((a) => (
                      <CapTab key={a.id} on={editing === a.id} onClick={() => setTab(a.id)} marked={!!overrides[a.id]?.trim()}>
                        <PlatformBadge platform={a.platform} size="sm" /> <span className="max-w-[110px] truncate">{a.name}</span>
                      </CapTab>
                    ))}
                  </div>
                )}
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9}
                  placeholder={editing === 'all'
                    ? 'Write the caption. It goes to every page picked — use the tabs above to change it for one page.'
                    : 'Wording only for this page. Leave empty to use the main caption.'}
                  className="w-full resize-y bg-transparent px-4 py-3 text-sm leading-relaxed text-white placeholder:text-gray-600 focus:outline-none" />
                <div className="flex items-center gap-2 border-t border-[#242424] px-3 py-2">
                  <button type="button" onClick={() => fileRef.current?.click()} title="Add pictures or video"
                    className="grid h-8 w-8 place-items-center rounded-lg bg-[#1f1f1f] text-gray-300 hover:text-orange-400"><ImagePlus size={16} /></button>
                  <span className={`ml-auto text-[11px] ${hasIg && text.length > IG_LIMIT ? 'text-red-400' : 'text-gray-600'}`}>
                    {text.length}{hasIg ? ` / ${IG_LIMIT}` : ''}
                  </span>
                </div>
              </div>

              <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void addFiles(e.dataTransfer.files) }}
                className="rounded-xl border border-dashed border-[#2f2f2f] bg-[#141414] p-3">
                {items.length > 0 && (
                  <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {items.map((m, i) => (
                      <div key={m.key} className="group relative aspect-square overflow-hidden rounded-lg bg-black">
                        <Thumb m={m} />
                        {m.uploading && <span className="absolute inset-0 grid place-items-center bg-black/60"><Loader2 size={18} className="animate-spin text-white" /></span>}
                        {m.error && <span className="absolute inset-0 grid place-items-center bg-red-950/80 p-1 text-center text-[10px] text-red-200">{m.error}</span>}
                        <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white">{i + 1}</span>
                        <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/60 p-0.5 sm:opacity-0 sm:group-hover:opacity-100">
                          <button type="button" onClick={() => move(m.key, -1)} aria-label="Move left" className="p-1 text-white"><ArrowLeft size={12} /></button>
                          <button type="button" onClick={() => setItems((xs) => xs.filter((x) => x.key !== m.key))} aria-label="Remove" className="p-1 text-red-300"><Trash2 size={12} /></button>
                          <button type="button" onClick={() => move(m.key, 1)} aria-label="Move right" className="p-1 text-white"><ArrowRight size={12} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <button type="button" onClick={() => fileRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg py-3 text-sm text-gray-400 hover:text-white">
                  <ImagePlus size={16} /> Add pictures or a video <span className="text-[11px] text-gray-600">(or drop here)</span>
                </button>
                <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" className="hidden"
                  onChange={(e) => void addFiles(e.target.files)} />
              </div>
              <p className="-mt-2 text-[11px] text-gray-600">Pictures up to 8 MB (JPG/PNG). Video up to 100 MB (MP4). Carousel 2–10.</p>

              {clientStepOn() && (
                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#242424] bg-[#171717] px-4 py-3">
                  <span>
                    <span className="block text-sm text-white">Send to the client for approval</span>
                    <span className="block text-[11px] text-gray-500">Off: the client step is skipped for this post.</span>
                  </span>
                  <input type="checkbox" checked={needsClient} onChange={(e) => setNeedsClient(e.target.checked)} className="h-4 w-4 accent-orange-500" />
                </label>
              )}

              <div className="max-w-xs">
                <label className="mb-1.5 block text-xs font-medium text-gray-400" htmlFor="post-who">Given to</label>
                <select id="post-who" value={assignee} onChange={(e) => setAssignee(e.target.value)} className={input}>
                  <option value="">Me</option>
                  {ws.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                </select>
              </div>
            </div>
            {/* Bottom bar */}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#242424] px-4 py-3">
              {error && <div className="mr-auto max-w-xl flex-1"><ErrorLine text={error} /></div>}
              {stageNow === 'idea' && (
                <button onClick={() => save('idea')} disabled={busy}
                  className="rounded-lg border border-[#2a2a2a] px-4 py-2 text-sm text-gray-200 hover:bg-[#1f1f1f] disabled:opacity-50">
                  Keep as idea
                </button>
              )}
              <button onClick={() => save(isNew || stageNow === 'idea' ? 'writing' : null)} disabled={busy || uploading}
                className="rounded-lg border border-orange-500/50 px-4 py-2 text-sm text-orange-300 hover:bg-orange-500/10 disabled:opacity-50">
                Save as draft
              </button>
              <div className="w-[210px]" title="Planned date — shows on the calendar">
                <DateTimeField id="post-when" value={when} onChange={setWhen} />
              </div>
              {when && (
                <button onClick={() => setWhen('')} title="No date" aria-label="Clear date"
                  className="grid h-9 w-9 place-items-center rounded-lg border border-[#2a2a2a] text-gray-400 hover:text-white"><Trash2 size={15} /></button>
              )}
              {sendable && (
                <button onClick={() => save('next')} disabled={busy || uploading}
                  className="flex items-center gap-2 rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-50">
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {nextStep ? `Send to ${nextStep.name}` : 'Send on'}
                </button>
              )}
            </div>
          </section>

          {/* 3 — How it looks */}
          <section className={`${panel} lg:overflow-y-auto`}>
            {panelHead(<Eye size={17} />, 'How it looks', (
              <button onClick={onClose} aria-label="Close"
                className="grid h-9 w-9 place-items-center rounded-lg border border-[#2a2a2a] text-gray-300 hover:text-white">
                <X size={17} />
              </button>
            ))}
            <div className="px-4 pb-4">
              {picked.length === 0 ? (
                <div className="grid aspect-[4/5] place-items-center rounded-xl border border-[#242424] bg-[#171717] px-8 text-center text-sm text-gray-500">
                  Pick a page on the left to see the preview
                </div>
              ) : (
                <PostPreview targets={previewTargets} kind={kind} when={when ? fromInputDT(when) : null}
                  media={good.length ? good : items.filter((i) => i.localUrl && !i.error)} />
              )}
            </div>
          </section>
      </div>
    </div>
  )
}

function CapTab({ on, onClick, marked, children }: { on: boolean; onClick: () => void; marked?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={`flex shrink-0 items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-1.5 text-xs ${
        on ? 'border-orange-500 text-orange-300' : 'border-transparent text-gray-500 hover:text-white'}`}>
      {children}
      {marked && <span className="h-1.5 w-1.5 rounded-full bg-orange-400" title="Own wording" />}
    </button>
  )
}

// One square in the strip: the local copy while uploading, the stored file after.
function Thumb({ m }: { m: Item }) {
  const url = m.localUrl ?? (m.path ? mediaUrl(m.path) : undefined)
  if (!url) return null
  return isVideo(m)
    ? <video src={url} className="h-full w-full object-cover" muted preload="metadata" />
    : <img src={url} alt="" className="h-full w-full object-cover" />
}