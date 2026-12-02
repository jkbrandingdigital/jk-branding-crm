import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarCheck, CalendarClock, CalendarDays, Check, ChevronLeft, ChevronRight, ChevronsUpDown, Columns3, Eye, FileText, History,
  LayoutGrid, Lightbulb, PenLine, Workflow, PenSquare, Plus, PlusCircle, Search, UserCheck,
} from 'lucide-react'
import type { WorkspaceDetail } from '../../lib/digital'
import { STEP_COLOR, bucketOf, flowSteps, ideasOn, fmtTime, istDay, stageInfo, type PostRow, type StepKind, type WfStep } from '../../lib/digitalPosts'
import { PostRowSlim, PostThumb, Unseen } from './PostCard'
import AllPosts from './AllPosts'

/*
  Calendar — the same posts as the Library, laid out by date.

    Month    the planned date of every post (hover a day: + Post / + Idea)
    Queue    approved and dated, waiting to go out (scheduled, once Meta is on)
    Drafts   still being worked on, dated or not
    History  out, or failed
    All      every post as cards, with stage filters (was the old Library)
    Kanban   Ideas · Writing (+ changes asked) · Head review · Client
             review · Approved

  Picked from the big view button at the top (like a scheduling tool);
  search filters every view.

  All of it comes from the one list loaded for the workspace — switching
  views costs no extra call.
*/
type View = 'month' | 'queue' | 'drafts' | 'history' | 'kanban' | 'all'
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function CalendarTab({ ws, posts, view, setView, onOpen, onNew, onWorkflow }: {
  ws: WorkspaceDetail
  posts: PostRow[] | null
  view: View
  setView: (v: View) => void
  onOpen: (id: string) => void
  onNew: (day?: string | null, idea?: boolean) => void
  onWorkflow: () => void
}) {
  const [q, setQ] = useState('')
  const all = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (posts ?? []).filter((p) => !s || `${p.title ?? ''} ${p.caption} ${p.assignee ?? ''}`.toLowerCase().includes(s))
  }, [posts, q])
  const can = ws.rights.create

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ViewPicker view={view} setView={setView} />
        {view !== 'all' && (<>
        <div className="relative ml-auto w-full sm:w-60">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search posts…"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#151515] py-2 pl-8 pr-3 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
        </div>
        {view !== 'month' && (
          <button onClick={() => setView('month')}
            className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] px-3 py-2 text-sm text-gray-200 hover:bg-[#1f1f1f]">
            <CalendarDays size={15} /> Month
          </button>
        )}
        {view === 'kanban' && (
          <button onClick={onWorkflow}
            className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] px-3 py-2 text-sm text-gray-200 hover:bg-[#1f1f1f]">
            <Workflow size={15} /> Workflow
          </button>
        )}
        {can && ideasOn() && (
          <button onClick={() => onNew(null, true)}
            className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] px-3 py-2 text-sm text-gray-200 hover:bg-[#1f1f1f]">
            <Lightbulb size={15} /> Add idea
          </button>
        )}
        {can && view !== 'kanban' && (
          <button onClick={() => onNew(null)}
            className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400">
            <Plus size={15} /> New post
          </button>
        )}
        </>)}
      </div>

      {posts === null && <p className="py-10 text-center text-sm text-gray-500">Loading…</p>}
      {view === 'all' && <AllPosts ws={ws} posts={posts} onOpen={onOpen} onNew={onNew} />}
      {posts && view === 'month' && <Month posts={all} onOpen={onOpen} onNew={can ? onNew : undefined} />}
      {posts && view === 'kanban' && <Kanban posts={all} onOpen={onOpen} onNew={can ? onNew : undefined} />}
      {posts && (view === 'queue' || view === 'drafts' || view === 'history') && (
        <Lists posts={all} which={view} onOpen={onOpen} onNew={can ? () => onNew(null) : undefined} />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The view picker: a big button with the view's name, and a menu.
const VIEWS: { key: View; label: string; sub: string; icon: typeof CalendarDays }[] = [
  { key: 'month', label: 'Calendar', sub: 'Month view', icon: CalendarDays },
  { key: 'queue', label: 'Queue', sub: 'Approved, waiting to go out', icon: CalendarClock },
  { key: 'history', label: 'History', sub: 'Already out', icon: History },
  { key: 'drafts', label: 'Drafts', sub: 'Still being worked on', icon: FileText },
  { key: 'kanban', label: 'Kanban', sub: 'Team board by stage', icon: Columns3 },
  { key: 'all', label: 'All posts', sub: 'Every post, search and filter', icon: LayoutGrid },
]

function ViewPicker({ view, setView }: { view: View; setView: (v: View) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const cur = VIEWS.find((v) => v.key === view) ?? VIEWS[0]
  const Icon = cur.icon
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex items-center gap-3 rounded-xl px-1 py-1 text-left hover:bg-[#161616]">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-orange-500/15 text-orange-400"><Icon size={20} /></span>
        <span>
          <span className="block text-lg font-semibold leading-tight text-white">{cur.label}</span>
          <span className="block text-xs text-gray-500">{cur.sub}</span>
        </span>
        <ChevronsUpDown size={16} className="ml-1 text-orange-400" />
      </button>
      {open && (
        <ul className="absolute left-0 top-full z-30 mt-2 w-60 overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#171717] py-1.5 shadow-2xl">
          {VIEWS.map((v) => {
            const I = v.icon
            const on = v.key === view
            return (
              <li key={v.key}>
                <button onClick={() => { setView(v.key); setOpen(false) }}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-[#222] ${on ? 'font-semibold text-orange-400' : 'text-gray-200'}`}>
                  <I size={16} className={on ? 'text-orange-400' : 'text-gray-500'} />
                  <span className="flex-1">{v.label}</span>
                  {on && <Check size={15} />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
function Month({ posts, onOpen, onNew }: { posts: PostRow[]; onOpen: (id: string) => void; onNew?: (day: string, idea?: boolean) => void }) {
  const today = istDay(new Date().toISOString())
  const [ym, setYm] = useState(today.slice(0, 7))      // yyyy-mm
  const [y, m] = ym.split('-').map(Number)

  const days = useMemo(() => {
    const first = new Date(Date.UTC(y, m - 1, 1))
    const lead = (first.getUTCDay() + 6) % 7               // Monday first
    const start = new Date(Date.UTC(y, m - 1, 1 - lead))
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getTime() + i * 86400000)
      return d.toISOString().slice(0, 10)
    })
  }, [y, m])

  const byDay = useMemo(() => {
    const map: Record<string, PostRow[]> = {}
    for (const p of posts) {
      if (!p.scheduled_at) continue
      const k = istDay(p.scheduled_at)
      ;(map[k] ??= []).push(p)
    }
    for (const k of Object.keys(map)) map[k].sort((a, b) => (a.scheduled_at ?? '').localeCompare(b.scheduled_at ?? ''))
    return map
  }, [posts])

  const shift = (by: number) => {
    const d = new Date(Date.UTC(y, m - 1 + by, 1))
    setYm(d.toISOString().slice(0, 7))
  }
  const title = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const undated = posts.filter((p) => !p.scheduled_at).length
  const inMonth = days.filter((d) => d.slice(0, 7) === ym).reduce((n, d) => n + (byDay[d]?.length ?? 0), 0)

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button onClick={() => shift(-1)} className="rounded-lg border border-[#2a2a2a] p-1.5 text-gray-300 hover:bg-[#1f1f1f]" aria-label="Previous month"><ChevronLeft size={16} /></button>
        <button onClick={() => shift(1)} className="rounded-lg border border-[#2a2a2a] p-1.5 text-gray-300 hover:bg-[#1f1f1f]" aria-label="Next month"><ChevronRight size={16} /></button>
        <h3 className="text-lg font-semibold text-white">{title}</h3>
        {ym !== today.slice(0, 7) && (
          <button onClick={() => setYm(today.slice(0, 7))} className="rounded-lg px-2 py-1 text-xs text-orange-400 hover:text-orange-300">Today</button>
        )}
        <span className="ml-auto text-xs text-gray-500">
          {inMonth} this month{undated ? ` · ${undated} with no date (see Drafts)` : ''}
        </span>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[720px] overflow-hidden rounded-xl border border-[#242424]">
          <div className="grid grid-cols-7 bg-[#161616] text-center text-[11px] font-medium uppercase tracking-wide text-gray-500">
            {WEEK.map((w) => <div key={w} className="py-2">{w}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const list = byDay[d] ?? []
              const out = d.slice(0, 7) !== ym
              const isToday = d === today
              const past = d < today
              return (
                <div key={d}
                  className={`group relative min-h-[112px] border-r border-t border-[#202020] p-1.5 [&:nth-child(7n)]:border-r-0 ${
                    out ? 'bg-[#0e0e0e]' : 'bg-[#131313]'}`}>
                  <div className="mb-1 flex items-center justify-between">
                    <span className={`grid h-6 w-6 place-items-center rounded-full text-xs ${
                      isToday ? 'bg-orange-500 font-bold text-black' : out ? 'text-gray-700' : 'text-gray-400'}`}>
                      {Number(d.slice(8))}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {list.slice(0, 3).map((p) => (
                      <button key={p.id} onClick={() => onOpen(p.id)}
                        className="flex w-full items-center gap-1.5 rounded-md bg-[#1b1b1b] px-1.5 py-1 text-left text-[11px] hover:bg-[#242424]">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${stageInfo(p.stage).dot}`} />
                        <span className="shrink-0 text-gray-500">{fmtTime(p.scheduled_at as string)}</span>
                        <span className="truncate text-gray-200">{p.title || p.caption || 'Untitled'}</span>
                        {p.unseen > 0 && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />}
                      </button>
                    ))}
                    {list.length > 3 && (
                      <button onClick={() => onOpen(list[3].id)} className="px-1.5 text-[11px] text-gray-500 hover:text-white">
                        +{list.length - 3} more
                      </button>
                    )}
                  </div>
                  {/* Hover a day (always shown on touch screens): add a post or an idea for it. */}
                  {onNew && !past && (
                    <div className="mt-1.5 flex justify-center gap-1.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                      <button onClick={() => onNew(d)} aria-label={`New post on ${d}`}
                        className="flex items-center gap-1 rounded-md bg-orange-500/15 px-2 py-1 text-[11px] font-medium text-orange-300 hover:bg-orange-500/25">
                        <PlusCircle size={12} /> Post
                      </button>
                      {ideasOn() && <button onClick={() => onNew(d, true)} aria-label={`New idea on ${d}`}
                        className="flex items-center gap-1 rounded-md bg-violet-500/15 px-2 py-1 text-[11px] font-medium text-violet-300 hover:bg-violet-500/25">
                        <Lightbulb size={12} /> Idea
                      </button>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-gray-500">
        {flowSteps().map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${STEP_COLOR[s.color].dot}`} /> {s.name}</span>)}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
function Lists({ posts, which, onOpen, onNew }: { posts: PostRow[]; which: 'queue' | 'drafts' | 'history'; onOpen: (id: string) => void; onNew?: () => void }) {
  const rows = posts.filter((p) => bucketOf(p) === which)
  rows.sort((a, b) => {
    const ka = (which === 'history' ? a.published_at : a.scheduled_at) ?? '9999'
    const kb = (which === 'history' ? b.published_at : b.scheduled_at) ?? '9999'
    return which === 'history' ? kb.localeCompare(ka) : ka.localeCompare(kb)
  })

  // Grouped by day, like a queue.
  const groups: { day: string; label: string; items: PostRow[] }[] = []
  for (const p of rows) {
    const at = which === 'history' ? p.published_at : p.scheduled_at
    const day = at ? istDay(at) : 'none'
    let g = groups[groups.length - 1]
    if (!g || g.day !== day) {
      g = {
        day,
        label: at ? new Date(at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long' }) : 'No date yet',
        items: [],
      }
      groups.push(g)
    }
    g.items.push(p)
  }

  const empty: Record<typeof which, [string, string]> = {
    queue: ['No posts in the queue', 'Approved posts with a date show here, waiting to go out.'],
    drafts: ['No drafts', 'Posts still being written or checked show here.'],
    history: ['Nothing has gone out yet', 'Posts sent from the CRM show here. Publishing starts once Meta approves the app.'],
  }
  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-[#1f1f1f] bg-[#121212] px-6 py-14 text-center">
        <EmptyArt />
        <p className="mt-6 text-lg font-semibold text-white">{empty[which][0]}</p>
        <p className="mt-1 max-w-sm text-sm text-gray-500">{empty[which][1]}</p>
        {onNew && (
          <button onClick={onNew}
            className="mt-5 flex items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-black hover:bg-orange-400">
            <PenSquare size={16} /> Share a post
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.day}>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{g.label}</h4>
          <div className="space-y-2">{g.items.map((p) => <PostRowSlim key={p.id} p={p} onOpen={onOpen} />)}</div>
        </section>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Kanban — one wide column per switched-on step of the workflow (the
// Head sets them up in Workflow Builder). "Changes asked" sits in Writing
// (it goes back to the writer), marked red.
const KIND_LOOK: Record<StepKind, { icon: typeof CalendarDays; empty: [string, string] }> = {
  idea:   { icon: Lightbulb, empty: ['No ideas yet', 'Note ideas before writing starts. Click + to add one.'] },
  work:   { icon: PenLine, empty: ['Nothing here', 'Posts being worked on show here.'] },
  review: { icon: Eye, empty: ['Nothing to review', 'Posts waiting for approval show here.'] },
  client: { icon: UserCheck, empty: ['Nothing with the client', 'Posts sent on the review link show here.'] },
  final:  { icon: CalendarCheck, empty: ['Nothing approved yet', 'Approved posts show here, ready to be scheduled.'] },
}

function Kanban({ posts, onOpen, onNew }: { posts: PostRow[]; onOpen: (id: string) => void; onNew?: (day?: string | null, idea?: boolean) => void }) {
  const live = posts.filter((p) => bucketOf(p) !== 'history')
  const cols = flowSteps().map((st: WfStep) => ({
    key: st.key, label: st.name, dot: STEP_COLOR[st.color].dot, tone: STEP_COLOR[st.color].icon,
    stages: st.key === 'writing' ? ['writing', 'changes'] : [st.key],
    icon: KIND_LOOK[st.kind].icon,
    empty: st.key === 'writing' ? ['Nothing in writing', 'Drafts being written show here. Click + to start one.'] as [string, string] : KIND_LOOK[st.kind].empty,
    add: st.kind === 'idea' ? 'idea' as const : st.key === 'writing' ? 'post' as const : undefined,
  }))
  return (
    <div className="overflow-x-auto pb-3">
      <div className="flex min-h-[60vh] gap-4">
        {cols.map((c) => {
          const items = live.filter((p) => c.stages.includes(p.stage))
            .sort((a, b) => (a.scheduled_at ?? '9999').localeCompare(b.scheduled_at ?? '9999'))
          const Icon = c.icon
          return (
            <div key={c.key} className="flex w-[300px] shrink-0 flex-col rounded-2xl border border-dashed border-[#2a2a2a] bg-[#111]">
              <div className="flex items-center gap-2 px-4 py-3.5">
                <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                <span className="font-semibold text-white">{c.label}</span>
                <span className="rounded-md bg-[#1f1f1f] px-1.5 text-[11px] text-gray-400">{items.length}</span>
                {onNew && c.add && (
                  <button onClick={() => onNew(null, c.add === 'idea')} aria-label={`Add to ${c.label}`}
                    className="ml-auto grid h-7 w-7 place-items-center rounded-lg border border-[#2a2a2a] bg-[#181818] text-gray-300 hover:border-orange-500/60 hover:text-orange-400">
                    <Plus size={15} />
                  </button>
                )}
              </div>
              <div className="flex-1 space-y-2.5 px-3 pb-3">
                {items.length === 0 && (
                  <div className="flex flex-col items-center rounded-xl bg-[#171717] px-4 py-8 text-center">
                    <span className={`grid h-11 w-11 place-items-center rounded-xl ${c.tone}`}><Icon size={19} /></span>
                    <p className="mt-3 text-sm font-semibold text-white">{c.empty[0]}</p>
                    <p className="mt-1 text-xs text-gray-500">{c.empty[1]}</p>
                  </div>
                )}
                {items.map((p) => (
                  <button key={p.id} onClick={() => onOpen(p.id)}
                    className="w-full overflow-hidden rounded-xl border border-[#242424] bg-[#181818] text-left transition hover:-translate-y-0.5 hover:border-[#3a3a3a]">
                    {p.thumb && <PostThumb p={p} className="aspect-[16/9] w-full" />}
                    <div className="p-3">
                      <div className="flex items-start gap-2">
                        <p className="line-clamp-2 flex-1 text-sm text-white">{p.title || p.caption || 'Untitled'}</p>
                        <Unseen n={p.unseen} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {p.stage === 'changes' && (
                          <span className="rounded bg-red-950/60 px-1.5 py-0.5 text-[10px] font-medium text-red-300">Changes asked</span>
                        )}
                        {p.suggested_by && (
                          <span className="rounded bg-violet-950/60 px-1.5 py-0.5 text-[10px] font-medium text-violet-300">Client suggestion</span>
                        )}
                        {p.idea_vote && (
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${p.idea_vote === 'approve' ? 'bg-green-950/60 text-green-300' : 'bg-red-950/60 text-red-300'}`}>
                            Client {p.idea_vote === 'approve' ? 'liked' : 'declined'}
                          </span>
                        )}
                      </div>
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-gray-500">
                        <CalendarDays size={11} />
                        {p.scheduled_at ? new Date(p.scheduled_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }) : 'No date'}
                        {p.assignee && <span className="ml-auto truncate">{p.assignee.split(' ')[0]}</span>}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// A small drawing for empty lists (a page with rows and a person).
function EmptyArt() {
  return (
    <svg width="220" height="150" viewBox="0 0 220 150" fill="none" aria-hidden="true">
      <rect x="20" y="14" width="150" height="112" rx="6" fill="#1a1a1a" stroke="#2c2c2c" />
      <rect x="20" y="14" width="150" height="12" rx="6" fill="#f97316" opacity="0.85" />
      <circle cx="30" cy="20" r="1.8" fill="#111" /><circle cx="36" cy="20" r="1.8" fill="#111" /><circle cx="42" cy="20" r="1.8" fill="#111" />
      {[38, 56, 74, 92, 110].map((y) => (
        <g key={y}><rect x="32" y={y} width="12" height="10" rx="2" fill="#262626" /><rect x="50" y={y + 2} width="70" height="3" rx="1.5" fill="#2a2a2a" /><rect x="50" y={y + 7} width="44" height="2.5" rx="1.2" fill="#232323" /></g>
      ))}
      <rect x="92" y="50" width="70" height="44" rx="5" fill="#202020" stroke="#333" transform="rotate(4 127 72)" />
      <rect x="100" y="58" width="12" height="10" rx="2" fill="#f97316" transform="rotate(4 127 72)" />
      <circle cx="184" cy="54" r="8" fill="#3a3a3a" />
      <path d="M176 66h16l4 34h-24z" fill="#2f2f2f" />
      <path d="M178 100l-3 34M190 100l3 34" stroke="#3a3a3a" strokeWidth="5" strokeLinecap="round" />
      <path d="M178 72l-14 10" stroke="#3a3a3a" strokeWidth="4" strokeLinecap="round" />
      <path d="M150 138h60" stroke="#2c2c2c" />
    </svg>
  )
}

export type CalendarView = View