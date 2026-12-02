import { useEffect, useRef, useState } from 'react'
import { Clock, ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react'
import type { WorkspaceDetail } from '../../lib/digital'
import {
  DOW, LIB_KIND, MONTHS, isVideo, libApi, mediaUrl, uploadMedia,
  type Library, type LibraryKind, type Media, type Slot,
} from '../../lib/digitalPosts'
import { ErrorLine, Modal, PlatformBadge } from './ui'

/*
  The three boxes of the Library tab:
    LibraryModal     new / edit: name, type, season dates, default pages, pause
    TimeSlotsModal   days of the week × times
    BulkUploadModal  many pictures → one draft post each, in the library
*/
const input = 'w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none'
const label = 'mb-1.5 block text-xs font-medium text-gray-400'

const NAME_HINT: Record<LibraryKind, string> = {
  evergreen: 'Tips & quotes',
  campaign: 'New showroom launch',
  seasonal: 'Wedding season',
  festival: 'Festival greetings 2027',
  custom: 'My library',
}

// ===========================================================================
export function LibraryModal({ ws, kind: startKind, lib, onClose, onSaved }: {
  ws: WorkspaceDetail
  kind: LibraryKind
  lib: Library | null
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const live = ws.accounts.filter((a) => a.status !== 'disconnected')
  const [name, setName] = useState(lib?.name ?? (startKind === 'custom' ? '' : LIB_KIND[startKind].label))
  const [kind, setKind] = useState<LibraryKind>(lib?.kind ?? startKind)
  const [from, setFrom] = useState(split(lib?.season_from) ?? { d: 1, m: 11 })
  const [to, setTo] = useState(split(lib?.season_to) ?? { d: 28, m: 2 })
  const [accounts, setAccounts] = useState<string[]>(lib?.account_ids ?? live.filter((a) => a.mode === 'direct').map((a) => a.id))
  const [paused, setPaused] = useState(lib?.is_paused ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    try {
      const r = await libApi.save({
        id: lib?.id ?? null, ws: ws.id, name, kind,
        from: kind === 'seasonal' ? join(from) : null,
        to: kind === 'seasonal' ? join(to) : null,
        accounts, paused,
      })
      onSaved(r.id)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal title={lib ? 'Edit library' : 'New library'} sub={ws.name} onClose={onClose}
      footer={
        <>
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-gray-400 hover:text-white">Cancel</button>
          <button onClick={save} disabled={busy || !name.trim()}
            className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-50">
            {busy && <Loader2 size={14} className="animate-spin" />} {lib ? 'Save' : 'Create library'}
          </button>
        </>
      }>
      <div className="space-y-5">
        <div>
          <label className={label} htmlFor="lib-name">Name</label>
          <input id="lib-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={80}
            placeholder={`e.g. ${NAME_HINT[kind]}`} className={input} />
        </div>

        <div>
          <span className={label}>Type</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(LIB_KIND) as LibraryKind[]).map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)}
                className={`rounded-xl border p-3 text-left ${kind === k ? 'border-orange-500 bg-orange-500/10' : 'border-[#2a2a2a] hover:border-[#3a3a3a]'}`}>
                <span className="flex items-center gap-2 text-sm font-medium text-white">
                  {LIB_KIND[k].label}
                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${LIB_KIND[k].tone}`}>{LIB_KIND[k].tag}</span>
                </span>
                <span className="mt-1 block text-[11px] leading-snug text-gray-500">{LIB_KIND[k].sub}</span>
              </button>
            ))}
          </div>
        </div>

        {kind === 'seasonal' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <DayMonth label="Every year from" v={from} set={setFrom} />
            <DayMonth label="To" v={to} set={setTo} />
          </div>
        )}

        <div>
          <span className={label}>Pages its posts go to</span>
          {live.length === 0 ? (
            <p className="text-xs text-gray-500">No page added for this client yet — you can pick them later.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {live.map((a) => {
                const on = accounts.includes(a.id)
                return (
                  <button key={a.id} type="button"
                    onClick={() => setAccounts((xs) => (on ? xs.filter((x) => x !== a.id) : [...xs, a.id]))}
                    className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs ${
                      on ? 'border-orange-500 bg-orange-500/10 text-white' : 'border-[#2a2a2a] text-gray-400 hover:text-white'}`}>
                    <PlatformBadge platform={a.platform} />
                    <span className="max-w-[140px] truncate">{a.name}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {lib && (
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} className="accent-orange-500" />
            Pause this library (nothing from it goes out on the slots)
          </label>
        )}
        <ErrorLine text={error} />
      </div>
    </Modal>
  )
}

function DayMonth({ label: l, v, set }: { label: string; v: { d: number; m: number }; set: (x: { d: number; m: number }) => void }) {
  return (
    <div>
      <span className={label}>{l}</span>
      <div className="flex gap-2">
        <select value={v.d} onChange={(e) => set({ ...v, d: Number(e.target.value) })} className={input} aria-label={`${l} day`}>
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={v.m} onChange={(e) => set({ ...v, m: Number(e.target.value) })} className={input} aria-label={`${l} month`}>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </div>
    </div>
  )
}

// Seasons are kept as dates in the year 2000 (a leap year, so 29 Feb works).
function split(d: string | null | undefined) {
  return d ? { d: Number(d.slice(8, 10)), m: Number(d.slice(5, 7)) } : null
}
function join(x: { d: number; m: number }) {
  const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][x.m - 1]
  return `2000-${String(x.m).padStart(2, '0')}-${String(Math.min(x.d, max)).padStart(2, '0')}`
}

// ===========================================================================
type Row = { key: string; at: string; days: number[] }

export function TimeSlotsModal({ lib, onClose, onSaved }: { lib: Library; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => {
    const m = new Map<string, number[]>()
    for (const s of lib.slots) m.set(s.at, [...(m.get(s.at) ?? []), s.dow])
    const r = Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([at, days]) => ({ key: at, at, days }))
    return r.length ? r : [{ key: 'new', at: '11:00', days: [1, 3, 5] }]
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const total = rows.reduce((n, r) => n + (r.at ? r.days.length : 0), 0)
  const set = (key: string, patch: Partial<Row>) => setRows((xs) => xs.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  async function save() {
    setBusy(true)
    setError(null)
    try {
      const slots: Slot[] = rows.filter((r) => r.at).flatMap((r) => r.days.map((dow) => ({ dow, at: r.at.slice(0, 5) })))
      await libApi.setSlots(lib.id, slots)
      onSaved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal title="Time slots" sub={lib.name} onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-xs text-gray-500">{total} slot{total === 1 ? '' : 's'} a week</span>
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-gray-400 hover:text-white">Cancel</button>
          <button onClick={save} disabled={busy}
            className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-50">
            {busy && <Loader2 size={14} className="animate-spin" />} Save slots
          </button>
        </>
      }>
      <div className="space-y-4">
        <p className="text-sm text-gray-400">
          On which days and at what time should a post from this library go out? The next post in the library takes the next slot.
        </p>
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.key} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#242424] bg-[#161616] p-3">
              <label className="flex items-center gap-2">
                <Clock size={15} className="text-orange-400" />
                <input type="time" value={r.at} onChange={(e) => set(r.key, { at: e.target.value })}
                  className="rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-2 py-1.5 text-sm text-white [color-scheme:dark] focus:border-orange-500 focus:outline-none" />
              </label>
              <div className="flex flex-wrap gap-1">
                {DOW.map((d, i) => {
                  const on = r.days.includes(i + 1)
                  return (
                    <button key={d} type="button" onClick={() => set(r.key, { days: on ? r.days.filter((x) => x !== i + 1) : [...r.days, i + 1] })}
                      className={`h-8 w-10 rounded-lg text-xs font-medium ${on ? 'bg-orange-500 text-black' : 'bg-[#1f1f1f] text-gray-400 hover:text-white'}`}>
                      {d}
                    </button>
                  )
                })}
              </div>
              <button onClick={() => setRows((xs) => xs.filter((x) => x.key !== r.key))} aria-label="Remove time"
                className="ml-auto rounded-lg p-1.5 text-gray-500 hover:bg-red-950/40 hover:text-red-400"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
        <button onClick={() => setRows((xs) => [...xs, { key: crypto.randomUUID(), at: '18:00', days: [1, 2, 3, 4, 5] }])}
          className="flex items-center gap-1.5 text-sm text-orange-400 hover:text-orange-300">
          <Plus size={15} /> Add a time
        </button>
        <p className="rounded-lg bg-[#161616] px-3 py-2 text-[11px] text-gray-500">
          Slots are saved now. Posting on them by itself starts once Meta approves the app.
        </p>
        <ErrorLine text={error} />
      </div>
    </Modal>
  )
}

// ===========================================================================
type Up = { key: string; local: string; mime: string; m?: Media; uploading: boolean; error?: string }

export function BulkUploadModal({ ws, lib, onClose, onSaved }: { ws: WorkspaceDetail; lib: Library; onClose: () => void; onSaved: () => void }) {
  const [batch] = useState(() => crypto.randomUUID())
  const [items, setItems] = useState<Up[]>([])
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const blobs = useRef<string[]>([])
  useEffect(() => () => { (blobs.current ?? []).forEach((u) => URL.revokeObjectURL(u)) }, [])

  const pages = ws.accounts.filter((a) => lib.account_ids.includes(a.id) && a.status !== 'disconnected')
  const ready = items.filter((i) => i.m)
  const uploading = items.some((i) => i.uploading)

  async function addFiles(files: FileList | null) {
    if (!files?.length) return
    const list = Array.from(files).slice(0, Math.max(0, 50 - items.length))
    const fresh: Up[] = list.map((f) => ({ key: crypto.randomUUID(), local: URL.createObjectURL(f), mime: f.type, uploading: true }))
    blobs.current = [...(blobs.current ?? []), ...fresh.map((x) => x.local)]
    setItems((xs) => [...xs, ...fresh])
    // Three at a time, so a big pile does not choke the connection.
    let next = 0
    const worker = async () => {
      while (next < list.length) {
        const i = next++
        const key = fresh[i].key
        try {
          const m = await uploadMedia(ws.id, batch, list[i])
          setItems((xs) => xs.map((x) => (x.key === key ? { ...x, m, uploading: false } : x)))
        } catch (e) {
          setItems((xs) => xs.map((x) => (x.key === key ? { ...x, uploading: false, error: (e as Error).message } : x)))
        }
      }
    }
    await Promise.all([worker(), worker(), worker()])
    if (fileRef.current) fileRef.current.value = ''
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await libApi.bulkAdd(lib.id, ready.map((i) => i.m as Media), caption)
      onSaved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal wide title="Bulk upload" sub={`Into ${lib.name} — one draft post per picture or video`} onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-xs text-gray-500">{ready.length} ready{uploading ? ' · uploading…' : ''}</span>
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-gray-400 hover:text-white">Cancel</button>
          <button onClick={save} disabled={busy || uploading || ready.length === 0}
            className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-50">
            {busy && <Loader2 size={14} className="animate-spin" />} Add {ready.length || ''} post{ready.length === 1 ? '' : 's'}
          </button>
        </>
      }>
      <div className="space-y-4">
        <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void addFiles(e.dataTransfer.files) }}
          className="rounded-xl border border-dashed border-[#333] bg-[#141414] p-3">
          {items.length > 0 && (
            <div className="mb-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {items.map((i) => (
                <div key={i.key} className="group relative aspect-square overflow-hidden rounded-lg bg-black">
                  {isVideo(i)
                    ? <video src={i.local} className="h-full w-full object-cover" muted />
                    : <img src={i.m ? mediaUrl(i.m.path) : i.local} alt="" className="h-full w-full object-cover" />}
                  {i.uploading && <span className="absolute inset-0 grid place-items-center bg-black/60"><Loader2 size={16} className="animate-spin text-white" /></span>}
                  {i.error && <span className="absolute inset-0 grid place-items-center bg-red-950/85 p-1 text-center text-[10px] text-red-200">{i.error}</span>}
                  <button onClick={() => setItems((xs) => xs.filter((x) => x.key !== i.key))} aria-label="Remove"
                    className="absolute right-1 top-1 rounded bg-black/70 p-1 text-red-300 sm:opacity-0 sm:group-hover:opacity-100"><X size={11} /></button>
                </div>
              ))}
            </div>
          )}
          <button type="button" onClick={() => fileRef.current?.click()} disabled={items.length >= 50}
            className="flex w-full items-center justify-center gap-2 rounded-lg py-6 text-sm text-gray-400 hover:text-white disabled:opacity-50">
            <ImagePlus size={18} /> Pick pictures or videos <span className="text-[11px] text-gray-600">(up to 50 — or drop them here)</span>
          </button>
          <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" className="hidden"
            onChange={(e) => void addFiles(e.target.files)} />
        </div>

        <div>
          <label className={label} htmlFor="bulk-cap">Caption for all (optional — change each one later)</label>
          <textarea id="bulk-cap" value={caption} onChange={(e) => setCaption(e.target.value)} rows={3} className={`${input} resize-y`} />
        </div>

        <p className="text-xs text-gray-500">
          Goes to: {pages.length ? pages.map((p) => p.name).join(', ') : <span className="text-amber-300">no pages set on this library — pick them in Edit library, or on each post</span>}
        </p>
        <ErrorLine text={error} />
      </div>
    </Modal>
  )
}