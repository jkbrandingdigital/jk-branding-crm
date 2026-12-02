import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ImagePlus, Lightbulb, Loader2, Plus, Trash2, X } from 'lucide-react'
import type { WorkspaceDetail } from '../../lib/digital'
import { fmtWhen, isVideo, mediaUrl, postsApi, uploadMedia, type Media } from '../../lib/digitalPosts'
import { fromInputDT } from '../leads/leadUtils'
import { ErrorLine, PlatformBadge } from './ui'

/*
  New idea — a quick note before it becomes a post: a title, what it is
  about (tone, message, references — not the final caption), which pages
  it is meant for, and reference pictures. Saved as a post at stage "idea";
  whoever writes it later opens it in the full composer.

  The description is kept in the caption field, so the writer starts from
  it and replaces it with the real caption.
*/
type Item = { key: string; m?: Media; local: string; mime: string; uploading: boolean; error?: string }

export default function IdeaModal({ ws, day, onClose, onSaved }: {
  ws: WorkspaceDetail
  day?: string | null           // yyyy-mm-dd, when opened from a calendar day
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const live = ws.accounts.filter((a) => a.status !== 'disconnected')
  const [batch] = useState(() => crypto.randomUUID())
  const [title, setTitle] = useState('')
  const [about, setAbout] = useState('')
  const [accounts, setAccounts] = useState<string[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [when, setWhen] = useState(day ?? '')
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

  async function addFiles(files: FileList | null) {
    if (!files?.length) return
    const list = Array.from(files)
    const fresh: Item[] = list.map((f) => ({ key: crypto.randomUUID(), local: URL.createObjectURL(f), mime: f.type, uploading: true }))
    blobs.current = [...(blobs.current ?? []), ...fresh.map((x) => x.local)]
    setItems((xs) => [...xs, ...fresh])
    await Promise.all(list.map(async (f, i) => {
      const key = fresh[i].key
      try {
        const m = await uploadMedia(ws.id, batch, f)
        setItems((xs) => xs.map((x) => (x.key === key ? { ...x, m, uploading: false } : x)))
      } catch (e) {
        setItems((xs) => xs.map((x) => (x.key === key ? { ...x, uploading: false, error: (e as Error).message } : x)))
      }
    }))
    if (fileRef.current) fileRef.current.value = ''
  }

  async function save() {
    setError(null)
    if (!title.trim()) return setError('Give the idea a title.')
    if (items.some((i) => i.uploading)) return setError('Wait for the upload to finish.')
    setBusy(true)
    try {
      const media = items.filter((i) => i.m).map((i) => i.m as Media).slice(0, 10)
      const res = await postsApi.save({
        id: null, ws: ws.id, title, caption: about, kind: 'post',
        plannedAt: when ? fromInputDT(`${when}T11:00`) : null,
        accounts, media, overrides: {}, stage: 'idea',
      })
      onSaved(res.id)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const sec = 'border-t border-[#222] px-5 py-4'
  const head = 'mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-gray-500'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="New idea"
        className="flex max-h-[100dvh] w-full flex-col overflow-hidden bg-[#121212] sm:max-h-[92vh] sm:max-w-lg sm:rounded-2xl sm:border sm:border-[#2a2a2a]">
        <div className="flex items-center gap-3 px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-500/15 text-violet-300"><Lightbulb size={19} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-white">New idea</h2>
            <p className="text-xs text-gray-500">Note it down before it becomes a post.</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:text-white" aria-label="Close"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className={sec}>
            <p className={head}>Client</p>
            <p className="rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-gray-200">{ws.name}</p>
          </div>

          <div className="border-t border-[#222]">
            <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus maxLength={120}
              placeholder="Give this idea a title…"
              className="w-full bg-transparent px-5 py-4 text-lg font-semibold text-white placeholder:text-gray-600 focus:outline-none" />
          </div>
          <div className="border-t border-[#222]">
            <textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={5}
              placeholder="What is it about — message, tone, mood, look, references. Think out loud. This is not the final caption."
              className="w-full resize-none bg-transparent px-5 py-4 text-sm leading-relaxed text-gray-200 placeholder:text-gray-600 focus:outline-none" />
          </div>

          <div className={sec}>
            <p className={head}>For which pages</p>
            {live.length === 0 ? (
              <p className="text-xs text-gray-500">No page added for this client yet — you can pick them later.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {live.map((a) => {
                  const on = accounts.includes(a.id)
                  return (
                    <button key={a.id} type="button" title={a.name}
                      onClick={() => setAccounts((xs) => (on ? xs.filter((x) => x !== a.id) : [...xs, a.id]))}
                      className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs ${
                        on ? 'border-orange-500 bg-orange-500/10 text-white' : 'border-[#2a2a2a] text-gray-400 hover:text-white'}`}>
                      <PlatformBadge platform={a.platform} />
                      <span className="max-w-[130px] truncate">{a.name}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className={sec}>
            <p className={head}>Reference pictures</p>
            {items.length > 0 && (
              <div className="mb-3 grid grid-cols-4 gap-2">
                {items.map((i) => (
                  <div key={i.key} className="group relative aspect-square overflow-hidden rounded-lg bg-black">
                    {isVideo(i)
                      ? <video src={i.local} className="h-full w-full object-cover" muted />
                      : <img src={i.m ? mediaUrl(i.m.path) : i.local} alt="" className="h-full w-full object-cover" />}
                    {i.uploading && <span className="absolute inset-0 grid place-items-center bg-black/60"><Loader2 size={16} className="animate-spin text-white" /></span>}
                    {i.error && <span className="absolute inset-0 grid place-items-center bg-red-950/85 p-1 text-center text-[10px] text-red-200">{i.error}</span>}
                    <button onClick={() => setItems((xs) => xs.filter((x) => x.key !== i.key))} aria-label="Remove"
                      className="absolute right-1 top-1 rounded bg-black/70 p-1 text-red-300 sm:opacity-0 sm:group-hover:opacity-100">
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button type="button" onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void addFiles(e.dataTransfer.files) }}
              className="flex w-full items-center gap-3 rounded-xl border border-dashed border-[#333] px-4 py-3 text-left hover:border-orange-500/60">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#1c1c1c] text-orange-400"><ImagePlus size={17} /></span>
              <span>
                <span className="block text-sm text-gray-200">Click to upload pictures or videos</span>
                <span className="block text-[11px] text-gray-500">JPG, PNG, MP4, MOV</span>
              </span>
            </button>
            <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime" className="hidden"
              onChange={(e) => void addFiles(e.target.files)} />
          </div>

          {when && (
            <div className={`${sec} flex items-center gap-2 text-sm text-gray-300`}>
              <CalendarDays size={15} className="text-orange-400" /> For {fmtWhen(fromInputDT(`${when}T11:00`)).split(',')[0]}
              <button onClick={() => setWhen('')} className="ml-auto text-xs text-gray-500 hover:text-white">No date</button>
            </div>
          )}
          {error && <div className="px-5 pb-3"><ErrorLine text={error} /></div>}
        </div>

        <div className="flex justify-end gap-3 border-t border-[#222] px-5 py-3">
          <button onClick={onClose} className="rounded-lg border border-[#2a2a2a] px-4 py-2 text-sm text-gray-300 hover:bg-[#1f1f1f]">Cancel</button>
          <button onClick={save} disabled={busy || !title.trim()}
            className="flex items-center gap-2 rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-40">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Add idea
          </button>
        </div>
      </div>
    </div>
  )
}