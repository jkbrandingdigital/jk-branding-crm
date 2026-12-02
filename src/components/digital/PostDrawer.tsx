import { useCallback, useEffect, useRef, useState } from 'react'
import { CalendarDays, CheckCircle2, Link2, Loader2, Pencil, Send, Trash2, Undo2, UserRound, X } from 'lucide-react'
import type { WorkspaceDetail } from '../../lib/digital'
import { KIND, ago, clientStepOn, fmtWhen, postsApi, stageInfo, type PostDetail, type Stage } from '../../lib/digitalPosts'
import PostPreview from './PostPreview'
import { ReviewLinkModal } from './ReviewLink'
import { ErrorLine } from './ui'

/*
  One post, from the side: how it looks, where it is in the work, what to
  do next, and the one thread where the team and the client talk.

  Opening it marks the client's comments as read.
*/
export default function PostDrawer({ ws, id, onClose, onChanged, onEdit }: {
  ws: WorkspaceDetail
  id: string
  onClose: () => void
  onChanged: () => void
  onEdit: (p: PostDetail) => void
}) {
  const [p, setP] = useState<PostDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [asking, setAsking] = useState<null | 'changes' | 'remove'>(null)
  const [reason, setReason] = useState('')
  const [link, setLink] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const d = await postsApi.get(id)
      setP(d)
      setError(null)
      if (d.comments.some((c) => c.author_kind === 'client')) {
        postsApi.seen(id).then(onChanged).catch(() => { /* not important */ })
      }
    } catch (e) {
      setError((e as Error).message)
    }
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [load])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [p?.comments.length])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  async function run(key: string, f: () => Promise<unknown>) {
    setBusy(key)
    setError(null)
    try {
      await f()
      await load()
      onChanged()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(null)
    }
  }

  const move = (stage: Stage, n?: string) => run(stage, () => postsApi.stage(id, stage, n))

  async function send() {
    if (!note.trim()) return
    if (await run('comment', () => postsApi.comment(id, note))) setNote('')
  }

  async function remove() {
    setBusy('remove')
    try {
      await postsApi.remove(id)
      onChanged()
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setBusy(null)
    }
  }

  const locked = p ? ['scheduled', 'publishing', 'published', 'partly'].includes(p.status) : true
  const canEdit = !!p?.rights.edit && !locked
  const f = p?.flow ?? { stage: '', kind: 'work' as const, next: null, can_advance: false, can_review: false, can_reopen: false, is_head: false }

  const btn = 'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm disabled:opacity-50'
  const main = `${btn} bg-orange-500 font-semibold text-black hover:bg-orange-400`
  const quiet = `${btn} border border-[#2a2a2a] text-gray-200 hover:bg-[#1f1f1f]`

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50" onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Post"
        className="flex h-[100dvh] w-full max-w-xl flex-col border-l border-[#242424] bg-[#111]">
        <header className="flex items-start gap-3 border-b border-[#222] bg-[#161616] px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold text-white">{p ? p.title || p.caption.slice(0, 60) || 'Untitled post' : 'Loading…'}</h2>
            {p && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full px-2 py-0.5 ${stageInfo(p.stage).cls}`}>{stageInfo(p.stage).label}</span>
                <span className="text-gray-500">{KIND[p.kind]}</span>
                <span className="flex items-center gap-1 text-gray-500"><CalendarDays size={12} /> {fmtWhen(p.scheduled_at)}</span>
              </div>
            )}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:text-white" aria-label="Close"><X size={18} /></button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <ErrorLine text={error} />
          {!p && !error && <p className="py-10 text-center"><Loader2 className="mx-auto animate-spin text-gray-500" /></p>}
          {p && (
            <>
              {/* What to do next — from the workflow (digital_post_actions) */}
              <div className="space-y-2 rounded-xl border border-[#242424] bg-[#161616] p-3">
                <NextLine p={p} />
                <div className="flex flex-wrap gap-2">
                  {f.can_advance && f.next && (
                    <button className={main} disabled={!!busy} onClick={() => move(f.next!.key)}>
                      <Send size={14} /> Send to {f.next.name}
                    </button>
                  )}
                  {f.can_review && f.kind === 'review' && f.next && (
                    <>
                      <button className={main} disabled={!!busy} onClick={() => move(f.next!.key)}>
                        <CheckCircle2 size={14} /> Approve → {f.next.name}
                      </button>
                      <button className={quiet} disabled={!!busy} onClick={() => { setAsking('changes'); setReason('') }}>
                        <Undo2 size={14} /> Send back
                      </button>
                    </>
                  )}
                  {f.kind === 'client' && (
                    <button className={quiet} onClick={() => setLink(true)}><Link2 size={14} /> Client link</button>
                  )}
                  {f.can_review && f.kind === 'client' && f.next && (
                    <>
                      <button className={quiet} disabled={!!busy} onClick={() => move(f.next!.key, 'Client approved on call / WhatsApp')}>
                        <CheckCircle2 size={14} /> Client said OK
                      </button>
                      <button className={quiet} disabled={!!busy} onClick={() => { setAsking('changes'); setReason('') }}>
                        <Undo2 size={14} /> Changes needed
                      </button>
                    </>
                  )}
                  {f.can_reopen && (
                    <button className={quiet} disabled={!!busy} onClick={() => move('writing', 'Opened again for changes')}>
                      <Undo2 size={14} /> Open again
                    </button>
                  )}
                  {canEdit && <button className={quiet} onClick={() => onEdit(p)}><Pencil size={14} /> Edit</button>}
                  {canEdit && (
                    <button className={`${btn} text-red-400 hover:bg-red-950/40`} onClick={() => setAsking('remove')}>
                      <Trash2 size={14} /> Remove
                    </button>
                  )}
                </div>
                {canEdit && clientStepOn() && ['idea', 'work'].includes(f.kind) && (
                  <label className="flex items-center gap-2 pt-1 text-xs text-gray-400">
                    <input type="checkbox" checked={p.needs_client} disabled={!!busy} className="accent-orange-500"
                      onChange={(e) => void run('client', () => postsApi.setClient(id, e.target.checked))} />
                    Send to the client for approval
                  </label>
                )}
                {asking === 'changes' && (
                  <div className="space-y-2 pt-1">
                    <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} autoFocus
                      placeholder="What should change?"
                      className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none" />
                    <div className="flex gap-2">
                      <button className={main} disabled={!reason.trim() || !!busy}
                        onClick={async () => { if (await move('changes', reason)) setAsking(null) }}>Send back</button>
                      <button className={quiet} onClick={() => setAsking(null)}>Cancel</button>
                    </div>
                  </div>
                )}
                {asking === 'remove' && (
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-sm">
                    <span className="text-amber-300">Remove this post?</span>
                    <button className={`${btn} bg-red-600 font-semibold text-white hover:bg-red-500`} disabled={busy === 'remove'} onClick={remove}>Remove</button>
                    <button className="text-xs text-gray-400 hover:text-white" onClick={() => setAsking(null)}>Keep</button>
                  </div>
                )}
              </div>

              {(p.suggested_by || p.idea_vote) && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {p.suggested_by && <span className="rounded-full bg-violet-950/60 px-2.5 py-1 text-violet-300">Suggested by the client · {p.suggested_by}</span>}
                  {p.idea_vote && (
                    <span className={`rounded-full px-2.5 py-1 ${p.idea_vote === 'approve' ? 'bg-green-950/60 text-green-300' : 'bg-red-950/60 text-red-300'}`}>
                      Client {p.idea_vote === 'approve' ? 'liked' : 'declined'} this idea{p.idea_vote_by ? ` · ${p.idea_vote_by}` : ''}
                    </span>
                  )}
                </div>
              )}

              <PostPreview kind={p.kind} media={p.media} when={p.scheduled_at}
                targets={p.targets.map((t) => ({ platform: t.platform, name: t.name, username: t.username, picture_url: t.picture_url, caption: t.caption_override || p.caption }))} />

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <Info k="Given to" v={p.assignee ?? '—'} />
                <Info k="Written by" v={p.creator ?? '—'} />
                <Info k="Sent to client" v={p.sent_to_client_at ? ago(p.sent_to_client_at) : '—'} />
                <Info k="Client answer" v={p.client_decided_at ? `${p.client_decided_by ?? 'Client'} · ${ago(p.client_decided_at)}` : '—'} />
              </dl>

              {/* The thread */}
              <section>
                <h3 className="mb-2 text-sm font-semibold text-white">Comments</h3>
                {p.comments.length === 0 && <p className="text-xs text-gray-500">No comments yet. The client's comments from the review link show here too.</p>}
                <ul className="space-y-2.5">
                  {p.comments.map((c, i) => (
                    <li key={c.id ?? i} className={`flex gap-2 ${c.author_kind === 'client' ? '' : 'flex-row-reverse'}`}>
                      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
                        c.author_kind === 'client' ? 'bg-amber-500/20 text-amber-300' : 'bg-orange-500/20 text-orange-300'}`}>
                        {c.author_kind === 'client' ? (c.name ?? 'C').slice(0, 1).toUpperCase() : <UserRound size={13} />}
                      </span>
                      <div className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${
                        c.author_kind === 'client' ? 'rounded-tl-sm bg-[#1d1a12] text-amber-50' : 'rounded-tr-sm bg-[#1c1c1c] text-gray-100'}`}>
                        <p className="mb-0.5 text-[11px] text-gray-500">
                          {c.name ?? 'Team'}{c.author_kind === 'client' && ' · client'} · {ago(c.created_at)}
                        </p>
                        {c.decision && (
                          <p className={`mb-1 text-[11px] font-semibold ${c.decision === 'approve' ? 'text-green-400' : 'text-red-300'}`}>
                            {c.decision === 'approve' ? '✓ Approved' : 'Asked for changes'}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap break-words">{c.body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <div ref={end} />
              </section>
            </>
          )}
        </div>

        {p && (
          <footer className="flex items-end gap-2 border-t border-[#222] bg-[#161616] px-4 py-3">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={1} placeholder="Write a comment…"
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }}
              className="max-h-32 min-h-[40px] flex-1 resize-y rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
            <button onClick={send} disabled={!note.trim() || busy === 'comment'} aria-label="Send"
              className="grid h-10 w-10 place-items-center rounded-lg bg-orange-500 text-black hover:bg-orange-400 disabled:opacity-40">
              {busy === 'comment' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </footer>
        )}
      </aside>
      {link && <ReviewLinkModal ws={ws} onClose={() => setLink(false)} />}
    </div>
  )
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg bg-[#161616] px-3 py-2">
      <dt className="text-gray-500">{k}</dt>
      <dd className="mt-0.5 truncate text-gray-200">{v}</dd>
    </div>
  )
}

// One line on where the post is and who has to act.
function NextLine({ p }: { p: PostDetail }) {
  const f = p.flow
  const here = stageInfo(p.stage).label
  const text =
    p.stage === 'changes' ? 'Changes asked — see the comments. Editing it puts it back to Writing.'
    : f.kind === 'idea' ? 'An idea. Write it up when it is picked.'
    : f.kind === 'work' ? `${here}.${f.next ? ` Send it to ${f.next.name} when it is ready.` : ''}`
    : f.kind === 'review' ? (f.can_review ? `Waiting for you in ${here}: approve it or send it back.` : `In ${here} — waiting for the reviewer.`)
    : f.kind === 'client' ? 'With the client on the review link.'
    : 'Approved. Scheduling to Facebook / Instagram opens once Meta approves the app.'
  return <p className="text-xs text-gray-400">{text}</p>
}