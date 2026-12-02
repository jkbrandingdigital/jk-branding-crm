import { useState } from 'react'
import { ChevronLeft, ChevronRight, Globe, Heart, MessageCircle, MoreHorizontal, Send, Share2, ThumbsUp, Bookmark, Play } from 'lucide-react'
import { PLATFORM, type Platform } from '../../lib/digital'
import { isVideo, mediaUrl, type Media, type PostKind } from '../../lib/digitalPosts'
import { PlatformBadge } from './ui'

/*
  How the post will look on Facebook and on Instagram. Used by the composer
  (live, while typing), the post drawer, and the client's review page — so
  the client sees the same thing the team sees.

  It is a look-alike for checking the wording and the crop, not a copy of
  either site.
*/
export type PreviewTarget = { platform: Platform; name: string; username?: string | null; picture_url?: string | null; caption: string }

// Local files in the composer are shown from blob: URLs, uploaded ones by path.
export type PreviewMedia = Media & { localUrl?: string }

const src = (m: PreviewMedia) => m.localUrl ?? mediaUrl(m.path)

export default function PostPreview({ targets, media, kind, when }: {
  targets: PreviewTarget[]
  media: PreviewMedia[]
  kind: PostKind
  when?: string | null
}) {
  const [pick, setPick] = useState(0)
  const shown = targets.length ? targets : [{ platform: 'facebook_page' as Platform, name: 'Page name', caption: '' }]
  const t = shown[Math.min(pick, shown.length - 1)]
  const ig = t.platform === 'instagram_business' || t.platform === 'instagram_personal'

  return (
    <div>
      {shown.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {shown.map((x, i) => (
            <button key={`${x.platform}-${x.name}-${i}`} onClick={() => setPick(i)}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                i === pick ? 'border-orange-500 bg-orange-500/10 text-orange-300' : 'border-[#2a2a2a] text-gray-400 hover:text-white'
              }`}>
              <PlatformBadge platform={x.platform} size="sm" />
              <span className="max-w-[120px] truncate">{x.name}</span>
            </button>
          ))}
        </div>
      )}
      {ig ? <Instagram t={t} media={media} kind={kind} /> : <Facebook t={t} media={media} when={when} />}
      <p className="mt-2 text-center text-[11px] text-gray-600">
        Preview of {PLATFORM[t.platform].label}. The real post may crop slightly differently.
      </p>
    </div>
  )
}

function Face({ t, size = 40 }: { t: PreviewTarget; size?: number }) {
  return t.picture_url ? (
    <img src={t.picture_url} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-full object-cover" />
  ) : (
    <span style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-full bg-gray-300 text-sm font-semibold text-gray-700">
      {t.name.trim().slice(0, 1).toUpperCase()}
    </span>
  )
}

// Long captions are cut like the apps do, with "See more".
function Caption({ text, limit, className }: { text: string; limit: number; className?: string }) {
  const [open, setOpen] = useState(false)
  if (!text) return null
  const long = text.length > limit
  return (
    <p className={`whitespace-pre-wrap break-words ${className ?? ''}`}>
      {long && !open ? text.slice(0, limit).trimEnd() + '… ' : text}
      {long && !open && <button onClick={() => setOpen(true)} className="font-semibold text-gray-500">See more</button>}
    </p>
  )
}

function Slides({ media, square }: { media: PreviewMedia[]; square: boolean }) {
  const [i, setI] = useState(0)
  if (media.length === 0) return null
  const m = media[Math.min(i, media.length - 1)]
  return (
    <div className={`relative bg-black ${square ? 'aspect-square' : ''}`}>
      {isVideo(m) ? (
        <div className="relative h-full w-full">
          <video src={src(m)} className={`w-full ${square ? 'h-full object-cover' : 'max-h-[480px] object-contain'}`} muted playsInline preload="metadata" />
          <span className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-black/50"><Play size={22} className="text-white" /></span>
          </span>
        </div>
      ) : (
        <img src={src(m)} alt="" className={`w-full ${square ? 'h-full object-cover' : 'max-h-[480px] object-contain'}`} />
      )}
      {media.length > 1 && (
        <>
          {i > 0 && (
            <button onClick={() => setI(i - 1)} aria-label="Previous"
              className="absolute left-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-black">
              <ChevronLeft size={16} />
            </button>
          )}
          {i < media.length - 1 && (
            <button onClick={() => setI(i + 1)} aria-label="Next"
              className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-black">
              <ChevronRight size={16} />
            </button>
          )}
          <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">{i + 1}/{media.length}</span>
        </>
      )}
    </div>
  )
}

function Facebook({ t, media, when }: { t: PreviewTarget; media: PreviewMedia[]; when?: string | null }) {
  const stamp = when
    ? new Date(when).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })
    : 'Just now'
  return (
    <div className="overflow-hidden rounded-lg bg-white text-[#050505] shadow-lg">
      <div className="flex items-center gap-2 px-3 pt-3">
        <Face t={t} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[15px] font-semibold">{t.name}</p>
          <p className="flex items-center gap-1 text-xs text-[#65676b]">{stamp} · <Globe size={11} /></p>
        </div>
        <MoreHorizontal size={18} className="text-[#65676b]" />
      </div>
      <Caption text={t.caption} limit={240} className="px-3 py-2 text-[15px] leading-snug" />
      <Slides media={media} square={false} />
      <div className="flex justify-around border-t border-[#e4e6eb] py-1.5 text-[13px] font-semibold text-[#65676b]">
        <span className="flex items-center gap-1.5"><ThumbsUp size={16} /> Like</span>
        <span className="flex items-center gap-1.5"><MessageCircle size={16} /> Comment</span>
        <span className="flex items-center gap-1.5"><Share2 size={16} /> Share</span>
      </div>
    </div>
  )
}

function Instagram({ t, media, kind }: { t: PreviewTarget; media: PreviewMedia[]; kind: PostKind }) {
  const handle = t.username || t.name.toLowerCase().replace(/\s+/g, '')
  if (kind === 'story' || kind === 'reel') {
    const m = media[0]
    return (
      <div className="relative mx-auto aspect-[9/16] max-h-[520px] overflow-hidden rounded-2xl bg-black text-white shadow-lg">
        {m && (isVideo(m)
          ? <video src={src(m)} className="h-full w-full object-cover" muted playsInline preload="metadata" />
          : <img src={src(m)} alt="" className="h-full w-full object-cover" />)}
        <div className="absolute inset-x-0 top-0 flex items-center gap-2 bg-gradient-to-b from-black/60 to-transparent p-3">
          <Face t={t} size={28} />
          <span className="text-sm font-semibold">{handle}</span>
          <span className="text-xs text-white/70">{kind === 'reel' ? 'Reel' : 'Story'}</span>
        </div>
        {kind === 'reel' && t.caption && (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-sm">
            <Caption text={t.caption} limit={80} />
          </div>
        )}
      </div>
    )
  }
  return (
    <div className="overflow-hidden rounded-lg bg-white text-[#262626] shadow-lg">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className="rounded-full bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#8134af] p-[2px]">
          <span className="block rounded-full bg-white p-[1px]"><Face t={t} size={30} /></span>
        </span>
        <span className="flex-1 truncate text-sm font-semibold">{handle}</span>
        <MoreHorizontal size={18} />
      </div>
      {media.length ? <Slides media={media} square /> : (
        <div className="grid aspect-square place-items-center bg-[#fafafa] text-xs text-[#8e8e8e]">Instagram needs a picture or video</div>
      )}
      <div className="flex items-center gap-4 px-3 pt-2.5">
        <Heart size={22} /><MessageCircle size={22} /><Send size={22} />
        <Bookmark size={22} className="ml-auto" />
      </div>
      <div className="px-3 pb-3 pt-1.5 text-sm">
        {t.caption && (
          <div className="flex gap-1">
            <span className="shrink-0 font-semibold">{handle}</span>
            <Caption text={t.caption} limit={125} />
          </div>
        )}
      </div>
    </div>
  )
}