import { useMemo, useState } from 'react'
import { Lightbulb, Plus, Search } from 'lucide-react'
import type { WorkspaceDetail } from '../../lib/digital'
import { flowSteps, ideasOn, stageInfo, type PostRow, type Stage } from '../../lib/digitalPosts'
import { PostCard } from './PostCard'
import { ReviewLinkButton } from './ReviewLink'

/*
  All posts — every post for this client, from first idea to approved,
  newest first (a view in the Calendar tab). Filter by stage; "Needs
  attention" is the head's pile (waiting for review), changes asked, and
  anything with unread client comments.
*/
type Filter = 'all' | 'mine' | Stage

export default function AllPosts({ ws, posts, onOpen, onNew }: {
  ws: WorkspaceDetail
  posts: PostRow[] | null
  onOpen: (id: string) => void
  onNew: (day?: string | null, idea?: boolean) => void
}) {
  const [f, setF] = useState<Filter>('all')
  const [q, setQ] = useState('')

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0, mine: 0 }
    for (const p of posts ?? []) {
      c.all++
      c[p.stage] = (c[p.stage] ?? 0) + 1
      if (needsMe(p, ws.rights.publish)) c.mine++
    }
    return c
  }, [posts, ws.rights.publish])

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (posts ?? [])
      .filter((p) => (f === 'all' ? true : f === 'mine' ? needsMe(p, ws.rights.publish) : p.stage === f))
      .filter((p) => !s || `${p.title ?? ''} ${p.caption}`.toLowerCase().includes(s))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
  }, [posts, f, q, ws.rights.publish])

  const chips: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'mine', label: 'Needs attention' },
    ...flowSteps().map((s) => ({ key: s.key as Filter, label: s.name })),
    { key: 'changes' as Filter, label: 'Changes asked' },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search posts"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#151515] py-2 pl-8 pr-3 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
        </div>
        <ReviewLinkButton ws={ws} />
        {ws.rights.create && (
          <>
            {ideasOn() && (
              <button onClick={() => onNew(null, true)}
                className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] px-3 py-2 text-sm text-gray-200 hover:bg-[#1f1f1f]">
                <Lightbulb size={15} /> Idea
              </button>
            )}
            <button onClick={() => onNew(null)}
              className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400">
              <Plus size={15} /> New post
            </button>
          </>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {chips.map((c) => (
          <button key={c.key} onClick={() => setF(c.key)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
              f === c.key ? 'border-orange-500 bg-orange-500/10 text-orange-300' : 'border-[#2a2a2a] text-gray-400 hover:text-white'
            }`}>
            {c.label}
            <span className={`rounded-full px-1.5 text-[10px] ${c.key === 'mine' && counts.mine ? 'bg-amber-500 text-black' : 'bg-[#1f1f1f] text-gray-500'}`}>
              {counts[c.key] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {posts === null && <p className="py-10 text-center text-sm text-gray-500">Loading…</p>}
      {posts && posts.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#2a2a2a] px-6 py-14 text-center">
          <p className="text-base font-semibold text-white">No posts yet</p>
          <p className="mt-1 text-sm text-gray-500">Start with an idea, or write the first post. Ideas need no picture.</p>
        </div>
      )}
      {posts && posts.length > 0 && shown.length === 0 && <p className="py-8 text-center text-sm text-gray-500">Nothing here.</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {shown.map((p) => <PostCard key={p.id} p={p} onOpen={onOpen} />)}
      </div>
    </div>
  )
}

function needsMe(p: PostRow, head: boolean) {
  return p.unseen > 0 || p.stage === 'changes' || !!p.suggested_by && p.stage === 'idea' || (head && stageInfo(p.stage).kind === 'review')
}