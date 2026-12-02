import { CalendarDays, Film, Images, MessageCircle } from 'lucide-react'
import { KIND, fmtWhen, stageInfo, isVideo, mediaUrl, type PostRow } from '../../lib/digitalPosts'
import { PlatformBadge } from './ui'

// A post as a card (library, queue lists) or as a slim row (kanban, calendar).

export function PostThumb({ p, className = '' }: { p: PostRow; className?: string }) {
  if (!p.thumb) {
    return (
      <div className={`grid place-items-center bg-[#191919] text-[11px] text-gray-600 ${className}`}>
        {p.caption ? <span className="line-clamp-4 px-3 text-left text-xs text-gray-400">{p.caption}</span> : 'No picture'}
      </div>
    )
  }
  const url = mediaUrl(p.thumb.path)
  return (
    <div className={`relative overflow-hidden bg-black ${className}`}>
      {isVideo(p.thumb)
        ? <video src={url} className="h-full w-full object-cover" muted preload="metadata" />
        : <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />}
      {p.media_count > 1 && (
        <span className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
          <Images size={10} /> {p.media_count}
        </span>
      )}
      {isVideo(p.thumb) && (
        <span className="absolute left-1.5 top-1.5 rounded bg-black/60 p-1 text-white"><Film size={10} /></span>
      )}
    </div>
  )
}

function Platforms({ p }: { p: PostRow }) {
  return (
    <span className="flex -space-x-1">
      {p.platforms.map((x) => <span key={x} className="rounded-full ring-2 ring-[#151515]"><PlatformBadge platform={x} size="sm" /></span>)}
    </span>
  )
}

export function Unseen({ n }: { n: number }) {
  if (!n) return null
  return (
    <span className="flex items-center gap-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-black" title="New client comments">
      <MessageCircle size={10} /> {n}
    </span>
  )
}

export function PostCard({ p, onOpen, showWs = false }: { p: PostRow; onOpen: (id: string) => void; showWs?: boolean }) {
  const s = stageInfo(p.stage)
  return (
    <button onClick={() => onOpen(p.id)}
      className="group flex flex-col overflow-hidden rounded-xl border border-[#242424] bg-[#151515] text-left transition hover:-translate-y-0.5 hover:border-[#3a3a3a]">
      <PostThumb p={p} className="aspect-[4/3] w-full" />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start gap-2">
          <p className="line-clamp-2 flex-1 text-sm font-medium text-white">{p.title || p.caption || 'Untitled'}</p>
          <Unseen n={p.unseen} />
        </div>
        {showWs && <p className="truncate text-[11px] text-orange-300/80">{p.workspace}</p>}
        <div className="mt-auto flex items-center gap-2 text-[11px] text-gray-500">
          <span className={`rounded-full px-2 py-0.5 ${s.cls}`}>{s.short}</span>
          <span>{KIND[p.kind]}</span>
          <span className="ml-auto"><Platforms p={p} /></span>
        </div>
        <p className="flex items-center gap-1 text-[11px] text-gray-500">
          <CalendarDays size={11} /> {fmtWhen(p.scheduled_at)}
          {p.assignee && <span className="ml-auto truncate">{p.assignee}</span>}
        </p>
      </div>
    </button>
  )
}

export function PostRowSlim({ p, onOpen }: { p: PostRow; onOpen: (id: string) => void }) {
  return (
    <button onClick={() => onOpen(p.id)}
      className="flex w-full items-center gap-3 rounded-lg border border-[#242424] bg-[#151515] p-2 text-left hover:border-[#3a3a3a]">
      <PostThumb p={p} className="h-12 w-12 shrink-0 rounded-md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-white">{p.title || p.caption || 'Untitled'}</p>
        <p className="mt-0.5 flex items-center gap-2 text-[11px] text-gray-500">
          <span className={`h-1.5 w-1.5 rounded-full ${stageInfo(p.stage).dot}`} /> {stageInfo(p.stage).short} · {fmtWhen(p.scheduled_at)}
        </p>
      </div>
      <Unseen n={p.unseen} />
      <Platforms p={p} />
    </button>
  )
}