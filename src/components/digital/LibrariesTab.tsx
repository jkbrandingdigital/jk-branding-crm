import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowRight, CalendarHeart, ChevronDown, Clock, FolderOpen, LayoutGrid, Layers, List,
  Loader2, MoreVertical, Pencil, Plus, Repeat, Rocket, Search, Sparkles, SunMedium, Trash2, Zap,
} from 'lucide-react'
import type { WorkspaceDetail } from '../../lib/digital'
import { LIB_KIND, libApi, seasonText, slotsText, stageInfo, type Library, type LibraryKind, type PostRow } from '../../lib/digitalPosts'
import { PostCard, PostRowSlim } from './PostCard'
import { ErrorLine } from './ui'
import { BulkUploadModal, LibraryModal, TimeSlotsModal } from './LibraryModals'

/*
  Library — the client's content libraries: folders of posts with a type
  (evergreen, campaign, seasonal, festival, custom) and time slots.

    No library yet   "Pick a starter" cards (+ Build from scratch)
    With libraries   list on the left (search), the open library on the
                     right: Add post (Write / Bulk upload), Time slots,
                     ⋮ (Edit / Remove), tabs Posts · Drafts · Approval

  Posts come from the one list DigitalHome loaded (library_id on each); the
  libraries themselves are one more call when the tab opens. ?lib= keeps
  the open library in the URL.

  Sending on the slots is DG9 (after Meta) — the slots are saved now.
*/
type Tab = 'posts' | 'drafts' | 'approval'
// Tabs follow the kind of workflow step, so the Head's own steps count too.
const TAB_KINDS: Record<Tab, string[]> = {
  posts: ['final'],
  drafts: ['idea', 'work'],
  approval: ['review', 'client'],
}
const inTab = (t: Tab, stage: string) => TAB_KINDS[t].includes(stageInfo(stage).kind)

const KIND_ICON: Record<LibraryKind, typeof Repeat> = {
  evergreen: Repeat, campaign: Rocket, seasonal: SunMedium, festival: CalendarHeart, custom: FolderOpen,
}

export default function LibrariesTab({ ws, posts, onOpen, onWrite, onChanged }: {
  ws: WorkspaceDetail
  posts: PostRow[] | null
  onOpen: (id: string) => void
  onWrite: (lib: Library) => void
  onChanged: () => void
}) {
  const [params, setParams] = useSearchParams()
  const libId = params.get('lib')
  const [libs, setLibs] = useState<Library[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [making, setMaking] = useState<LibraryKind | null>(null)
  const [editing, setEditing] = useState<Library | null>(null)
  const [slotsFor, setSlotsFor] = useState<Library | null>(null)
  const [bulkFor, setBulkFor] = useState<Library | null>(null)
  const can = ws.rights.create

  const load = useCallback(async () => {
    try {
      setLibs(await libApi.list(ws.id))
    } catch (e) {
      setError((e as Error).message)
      setLibs([])
    }
  }, [ws.id])
  useEffect(() => { setLibs(null); void load() }, [load])

  const open = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('lib', id)
    else next.delete('lib')
    setParams(next, { replace: true })
  }
  const cur = libs?.find((l) => l.id === libId) ?? libs?.[0] ?? null

  async function remove(l: Library) {
    if (!window.confirm(`Remove the library "${l.name}"? Its posts stay — they just leave the library.`)) return
    try {
      await libApi.remove(l.id)
      open(null)
      await load()
      onChanged()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const modals = (
    <>
      {(making || editing) && (
        <LibraryModal ws={ws} kind={making ?? editing?.kind ?? 'custom'} lib={editing}
          onClose={() => { setMaking(null); setEditing(null) }}
          onSaved={async (id) => { setMaking(null); setEditing(null); await load(); open(id) }} />
      )}
      {slotsFor && (
        <TimeSlotsModal lib={slotsFor} onClose={() => setSlotsFor(null)}
          onSaved={async () => { setSlotsFor(null); await load() }} />
      )}
      {bulkFor && (
        <BulkUploadModal ws={ws} lib={bulkFor} onClose={() => setBulkFor(null)}
          onSaved={async () => { setBulkFor(null); await load(); onChanged() }} />
      )}
    </>
  )

  if (libs === null) return <p className="py-10 text-center text-sm text-gray-500">Loading…</p>

  if (libs.length === 0) {
    return (
      <>
        <ErrorLine text={error} />
        <Starters can={can} onPick={setMaking} />
        {modals}
      </>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <LibraryList libs={libs} cur={cur?.id ?? null} onPick={open} onNew={can ? () => setMaking('custom') : undefined} />
      {cur && (
        <LibraryView key={cur.id} ws={ws} lib={cur} posts={(posts ?? []).filter((p) => p.library_id === cur.id)} loading={posts === null}
          can={can} error={error}
          onOpen={onOpen} onWrite={() => onWrite(cur)} onBulk={() => setBulkFor(cur)} onSlots={() => setSlotsFor(cur)}
          onEdit={() => setEditing(cur)} onRemove={() => remove(cur)} />
      )}
      {modals}
    </div>
  )
}

// ---------------------------------------------------------------------------
function Starters({ can, onPick }: { can: boolean; onPick: (k: LibraryKind) => void }) {
  const cards: { kind: LibraryKind; icon: typeof Repeat; tagIcon: typeof Repeat }[] = [
    { kind: 'evergreen', icon: Sparkles, tagIcon: Repeat },
    { kind: 'campaign', icon: Rocket, tagIcon: Zap },
    { kind: 'seasonal', icon: SunMedium, tagIcon: CalendarHeart },
    { kind: 'festival', icon: CalendarHeart, tagIcon: Layers },
  ]
  return (
    <div className="rounded-2xl border border-[#242424] bg-[#121212] p-6 sm:p-8">
      <h2 className="text-lg font-semibold text-white">Welcome to Content Libraries</h2>
      <p className="mt-1 text-sm text-gray-400">Keep this client's posts in folders — write once, reuse on the days and times you choose.</p>
      <h3 className="mt-7 text-xl font-bold text-white">Pick a starter that matches the work:</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => {
          const k = LIB_KIND[c.kind]
          const Icon = c.icon
          const Tag = c.tagIcon
          return (
            <button key={c.kind} disabled={!can} onClick={() => onPick(c.kind)}
              className="flex flex-col items-start rounded-2xl border border-[#262626] bg-[#161616] p-5 text-left transition hover:-translate-y-0.5 hover:border-orange-500/50 disabled:cursor-not-allowed disabled:opacity-60">
              <span className={`grid h-11 w-11 place-items-center rounded-xl ${k.tone}`}><Icon size={19} /></span>
              <span className="mt-4 font-semibold text-white">{k.label}</span>
              <span className="mt-1.5 flex-1 text-sm leading-relaxed text-gray-400">{k.sub}</span>
              <span className={`mt-4 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${k.tone}`}><Tag size={12} /> {k.tag}</span>
            </button>
          )
        })}
      </div>
      {can && (
        <div className="mt-8 text-center">
          <p className="text-xs text-gray-600">OR</p>
          <button onClick={() => onPick('custom')} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-orange-400 hover:text-orange-300">
            Build from scratch <ArrowRight size={16} />
          </button>
          <p className="mt-1 text-sm text-gray-500">Pick the name and type yourself.</p>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
function LibraryList({ libs, cur, onPick, onNew }: {
  libs: Library[]
  cur: string | null
  onPick: (id: string) => void
  onNew?: () => void
}) {
  const [q, setQ] = useState('')
  const shown = libs.filter((l) => !q.trim() || l.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <aside className="rounded-2xl border border-[#242424] bg-[#121212] p-3 lg:self-start">
      <div className="flex items-center gap-2 px-1 pb-3">
        <span className="font-semibold text-white">Libraries</span>
        <span className="rounded-md bg-[#1f1f1f] px-1.5 text-xs text-gray-400">{libs.length}</span>
        {onNew && (
          <button onClick={onNew} aria-label="New library"
            className="ml-auto grid h-8 w-8 place-items-center rounded-lg border border-[#2a2a2a] text-gray-300 hover:border-orange-500/60 hover:text-orange-400">
            <Plus size={15} />
          </button>
        )}
      </div>
      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a library…"
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] py-2 pl-8 pr-3 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
      </div>
      <ul className="mt-3 space-y-1">
        {shown.map((l) => {
          const Icon = KIND_ICON[l.kind]
          const n = l.counts.posts + l.counts.drafts + l.counts.approval
          return (
            <li key={l.id}>
              <button onClick={() => onPick(l.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left ${
                  l.id === cur ? 'bg-orange-500/10 text-orange-300' : 'text-gray-300 hover:bg-[#1a1a1a]'}`}>
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${LIB_KIND[l.kind].tone}`}><Icon size={15} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{l.name}</span>
                  <span className="block truncate text-[11px] text-gray-500">{LIB_KIND[l.kind].tag}{l.is_paused ? ' · paused' : ''}</span>
                </span>
                <span className="text-xs font-semibold">{n}</span>
              </button>
            </li>
          )
        })}
        {shown.length === 0 && <li className="py-4 text-center text-xs text-gray-500">No library matches.</li>}
      </ul>
    </aside>
  )
}

// ---------------------------------------------------------------------------
function LibraryView({ ws, lib, posts, loading, can, error, onOpen, onWrite, onBulk, onSlots, onEdit, onRemove }: {
  ws: WorkspaceDetail
  lib: Library
  posts: PostRow[]
  loading: boolean
  can: boolean
  error: string | null
  onOpen: (id: string) => void
  onWrite: () => void
  onBulk: () => void
  onSlots: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const [tab, setTab] = useState<Tab>('posts')
  const [asGrid, setAsGrid] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const addBox = useRef<HTMLDivElement>(null)
  const menuBox = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!addOpen && !menu) return
    const close = (e: MouseEvent) => {
      if (addBox.current && !addBox.current.contains(e.target as Node)) setAddOpen(false)
      if (menuBox.current && !menuBox.current.contains(e.target as Node)) setMenu(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [addOpen, menu])

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { posts: 0, drafts: 0, approval: 0 }
    for (const p of posts) for (const t of Object.keys(TAB_KINDS) as Tab[]) if (inTab(t, p.stage)) c[t]++
    return c
  }, [posts])
  const shown = posts.filter((p) => inTab(tab, p.stage)).sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  const Icon = KIND_ICON[lib.kind]
  const pages = ws.accounts.filter((a) => lib.account_ids.includes(a.id))

  const TABS: { key: Tab; label: string }[] = [
    { key: 'posts', label: 'Posts' }, { key: 'drafts', label: 'Drafts' }, { key: 'approval', label: 'Approval' },
  ]

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-[#242424] bg-[#121212]">
      <div className="flex flex-wrap items-center gap-3 border-b border-[#222] px-5 py-4">
        <span className={`grid h-10 w-10 place-items-center rounded-xl ${LIB_KIND[lib.kind].tone}`}><Icon size={18} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-bold text-white">{lib.name}</h2>
          <p className="truncate text-xs text-gray-500">
            {LIB_KIND[lib.kind].label}
            {lib.kind === 'seasonal' && lib.season_from && ` · ${seasonText(lib.season_from, lib.season_to)}`}
            {' · '}{pages.length ? pages.map((p) => p.name).join(', ') : 'no default pages'}
            {lib.is_paused && ' · paused'}
          </p>
        </div>
        {can && (
          <>
            <div ref={addBox} className="relative flex">
              <button onClick={onWrite}
                className="flex items-center gap-2 rounded-l-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400">
                <Plus size={15} /> Add post
              </button>
              <button onClick={() => setAddOpen(!addOpen)} aria-label="More ways to add"
                className="rounded-r-lg border-l border-black/20 bg-orange-500 px-2 text-black hover:bg-orange-400">
                <ChevronDown size={15} />
              </button>
              {addOpen && (
                <div className="absolute right-0 top-full z-20 mt-1 w-48 overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#181818] py-1 shadow-2xl">
                  <button onClick={() => { setAddOpen(false); onWrite() }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-200 hover:bg-[#222]">
                    <Pencil size={14} /> Write a post
                  </button>
                  <button onClick={() => { setAddOpen(false); onBulk() }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-200 hover:bg-[#222]">
                    <Layers size={14} /> Bulk upload
                  </button>
                </div>
              )}
            </div>
            <button onClick={onSlots}
              className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] px-3 py-2 text-sm text-gray-200 hover:bg-[#1f1f1f]">
              <Clock size={15} /> Time slots
              {lib.slots.length > 0 && <span className="rounded-full bg-orange-500/20 px-1.5 text-[11px] text-orange-300">{lib.slots.length}</span>}
            </button>
            <div ref={menuBox} className="relative">
              <button onClick={() => setMenu(!menu)} aria-label="More"
                className="grid h-9 w-9 place-items-center rounded-lg border border-[#2a2a2a] text-gray-400 hover:text-white">
                <MoreVertical size={16} />
              </button>
              {menu && (
                <div className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#181818] py-1 shadow-2xl">
                  <button onClick={() => { setMenu(false); onEdit() }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-200 hover:bg-[#222]">
                    <Pencil size={14} /> Edit library
                  </button>
                  <button onClick={() => { setMenu(false); onRemove() }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-400 hover:bg-[#222]">
                    <Trash2 size={14} /> Remove
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 border-b border-[#222] px-5">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-3 text-sm ${
              tab === t.key ? 'border-orange-500 font-semibold text-orange-300' : 'border-transparent text-gray-400 hover:text-white'}`}>
            {t.label}
            <span className={`rounded-md px-1.5 text-[11px] ${tab === t.key ? 'bg-orange-500/20' : 'bg-[#1f1f1f] text-gray-500'}`}>{counts[t.key]}</span>
          </button>
        ))}
        <span className="ml-auto hidden items-center gap-1.5 text-xs text-gray-500 md:flex"><Clock size={12} /> {slotsText(lib.slots)}</span>
        <div className="my-2 ml-3 flex rounded-lg border border-[#2a2a2a] p-0.5">
          <button onClick={() => setAsGrid(false)} aria-label="List"
            className={`rounded-md p-1.5 ${!asGrid ? 'bg-orange-500/15 text-orange-400' : 'text-gray-500 hover:text-white'}`}><List size={15} /></button>
          <button onClick={() => setAsGrid(true)} aria-label="Cards"
            className={`rounded-md p-1.5 ${asGrid ? 'bg-orange-500/15 text-orange-400' : 'text-gray-500 hover:text-white'}`}><LayoutGrid size={15} /></button>
        </div>
      </div>

      <div className="p-5">
        <ErrorLine text={error} />
        {loading && <p className="py-10 text-center"><Loader2 className="mx-auto animate-spin text-gray-500" /></p>}
        {!loading && posts.length === 0 && (
          <div className="py-8 text-center">
            <h3 className="text-2xl font-bold text-white">Start filling this library</h3>
            <p className="mt-2 text-sm text-gray-400">Choose how to add posts. You can mix both.</p>
            {can && (
              <div className="mx-auto mt-7 grid max-w-xl gap-4 sm:grid-cols-2">
                <StartCard icon={<Pencil size={18} />} tone="bg-sky-500/15 text-sky-300" title="Write a post" sub="Create one post by hand" onClick={onWrite} />
                <StartCard icon={<Layers size={18} />} tone="bg-emerald-500/15 text-emerald-300" title="Bulk upload" sub="Many pictures at once — one post each" onClick={onBulk} />
              </div>
            )}
            {lib.slots.length === 0 && can && (
              <button onClick={onSlots} className="mt-6 inline-flex items-center gap-1.5 text-sm text-orange-400 hover:text-orange-300">
                <Clock size={14} /> Set the time slots for this library
              </button>
            )}
          </div>
        )}
        {!loading && posts.length > 0 && shown.length === 0 && (
          <p className="py-10 text-center text-sm text-gray-500">
            {tab === 'posts' ? 'No approved posts yet — they show here once the client or the head approves.'
              : tab === 'drafts' ? 'No drafts.' : 'Nothing waiting for approval.'}
          </p>
        )}
        {shown.length > 0 && (asGrid ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {shown.map((p) => <PostCard key={p.id} p={p} onOpen={onOpen} />)}
          </div>
        ) : (
          <div className="space-y-2">{shown.map((p) => <PostRowSlim key={p.id} p={p} onOpen={onOpen} />)}</div>
        ))}
      </div>
    </section>
  )
}

function StartCard({ icon, tone, title, sub, onClick }: { icon: ReactNode; tone: string; title: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="flex flex-col items-center rounded-2xl border border-[#262626] bg-[#161616] px-4 py-6 text-center transition hover:-translate-y-0.5 hover:border-orange-500/50">
      <span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}>{icon}</span>
      <span className="mt-3 font-semibold text-white">{title}</span>
      <span className="mt-1 text-xs text-gray-500">{sub}</span>
    </button>
  )
}