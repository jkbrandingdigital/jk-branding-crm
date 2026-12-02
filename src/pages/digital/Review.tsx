import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import {
  AlertCircle, ArrowLeft, CalendarDays, CheckCircle2, Lightbulb, Loader2, MessageCircle, PencilLine, Plus, Send, ThumbsDown, ThumbsUp, X,
} from 'lucide-react'
import { ago, fmtWhen, mediaUrl, postsApi, type Comment, type ReviewPage, type ReviewPost } from '../../lib/digitalPosts'
import PostPreview from '../../components/digital/PostPreview'

/*
  The page a client opens from the review link: /review/<code>.

  Public — no CRM login; it sits outside the login gate in App.tsx, like
  /connect. The database gives it only this client's posts that the team
  sent for review (digital_review_open) — never drafts or anyone else's —
  and, when the Workflow settings allow, the client's ideas.

  The client types their name once (kept in this browser), then:
    To check / Changes asked / Approved   posts, as they will look on
        Facebook / Instagram — comment, approve or ask for changes
    Ideas (if switched on)   comment, like / decline (if switched on),
        and "Suggest an idea" (if switched on)
  The team sees every word in the post's thread and gets a notification.
*/
type Tab = 'open' | 'changes' | 'done' | 'ideas'

export default function Review() {
  const { token = '' } = useParams()
  const nameKey = `jk_review_name_${token.slice(0, 12)}`
  const [page, setPage] = useState<ReviewPage | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState(() => { try { return localStorage.getItem(nameKey) ?? '' } catch { return '' } })
  const [nameDraft, setNameDraft] = useState('')
  const [tab, setTab] = useState<Tab>('open')
  const [sel, setSel] = useState<string | null>(null)
  const [suggesting, setSuggesting] = useState(false)

  const load = useCallback(async () => {
    try {
      setPage(await postsApi.reviewOpen(token))
    } catch (e) {
      setError((e as Error).message)
    }
  }, [token])
  useEffect(() => { void load() }, [load])

  const ok = page?.ok ? page : null
  const posts = ok?.posts ?? []
  const ideas = ok?.ideas ?? []
  const groups = useMemo(() => ({
    open: posts.filter((p) => p.client_state === 'open'),
    changes: posts.filter((p) => p.client_state === 'changes'),
    done: posts.filter((p) => p.client_state === 'done'),
    ideas,
  }), [posts, ideas])
  const current = [...posts, ...ideas].find((p) => p.id === sel) ?? null
  const showIdeas = !!ok && (ok.settings.show_ideas || ok.settings.can_suggest)

  function saveName() {
    const n = nameDraft.trim()
    if (n.length < 2) return
    setName(n)
    try { localStorage.setItem(nameKey, n) } catch { /* fine, asked again next time */ }
  }

  const shell = (body: ReactNode) => (
    <div className="min-h-[100dvh] bg-[#0f0f0f] text-white">
      <header className="sticky top-0 z-20 border-b border-[#1f1f1f] bg-[#0f0f0f]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <img src="/logo.png" alt="JK Branding" className="h-8 w-auto" />
          {ok && <span className="truncate text-sm text-gray-400">Posts for <span className="text-white">{ok.company_name}</span></span>}
          {name && (
            <button onClick={() => { setName(''); setNameDraft(name) }} className="ml-auto text-xs text-gray-500 hover:text-white">
              {name} · change
            </button>
          )}
        </div>
      </header>
      {body}
    </div>
  )

  if (error) return shell(<Center title="Could not open" text={error} />)
  if (!page) return shell(<p className="flex justify-center py-24 text-gray-500"><Loader2 className="animate-spin" /></p>)
  if (!ok) return shell(<Center title="This link is not valid any more" text="Ask JK Branding to send you the new link." />)

  if (!name) {
    return shell(
      <div className="mx-auto max-w-sm px-4 py-16">
        <h1 className="text-xl font-semibold">Hello! Who is checking?</h1>
        <p className="mt-2 text-sm text-gray-400">Your name goes with your comments, so the team knows who said what.</p>
        <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} autoFocus placeholder="Your name"
          onKeyDown={(e) => { if (e.key === 'Enter') saveName() }}
          className="mt-5 w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2.5 text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
        <button onClick={saveName} disabled={nameDraft.trim().length < 2}
          className="mt-3 w-full rounded-lg bg-orange-500 py-2.5 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-40">
          Continue
        </button>
      </div>,
    )
  }

  const TABS: { key: Tab; label: string }[] = [
    { key: 'open', label: 'To check' },
    { key: 'changes', label: 'Changes' },
    { key: 'done', label: 'Approved' },
    ...(showIdeas ? [{ key: 'ideas' as Tab, label: 'Ideas' }] : []),
  ]
  const list = groups[tab]

  return shell(
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-5 lg:grid-cols-[340px_minmax(0,1fr)]">
      {/* The list — hidden on a phone while a post is open */}
      <aside className={current ? 'hidden lg:block' : ''}>
        <div className="flex gap-1 rounded-lg border border-[#242424] bg-[#151515] p-0.5">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => { setTab(t.key); setSel(null) }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs ${
                tab === t.key ? 'bg-orange-500 font-semibold text-black' : 'text-gray-400 hover:text-white'}`}>
              {t.label}
              <span className={`rounded-full px-1.5 text-[10px] ${tab === t.key ? 'bg-black/20' : 'bg-[#1f1f1f]'}`}>{groups[t.key].length}</span>
            </button>
          ))}
        </div>
        {tab === 'ideas' && ok.settings.can_suggest && (
          <button onClick={() => setSuggesting(true)}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-violet-500/50 py-2.5 text-sm text-violet-300 hover:bg-violet-500/10">
            <Plus size={15} /> Suggest an idea
          </button>
        )}
        {list.length === 0 && (
          <p className="py-12 text-center text-sm text-gray-500">
            {tab === 'open' ? 'Nothing waiting for you right now. New posts show up here on this same link.'
              : tab === 'ideas' ? 'No ideas yet.' : 'Nothing here.'}
          </p>
        )}
        <ul className="mt-3 space-y-2">
          {list.map((p) => (
            <li key={p.id}>
              <button onClick={() => setSel(p.id)}
                className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left ${
                  p.id === sel ? 'border-orange-500 bg-orange-500/5' : 'border-[#242424] bg-[#151515] hover:border-[#3a3a3a]'}`}>
                <Thumb p={p} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-white">{p.title || p.caption || 'Post'}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-gray-500">
                    {tab === 'ideas'
                      ? (p.suggested_by ? `Your idea · ${p.suggested_by}` : p.idea_vote ? (p.idea_vote === 'approve' ? 'You liked this' : 'You declined this') : 'Idea')
                      : <><CalendarDays size={11} /> {fmtWhen(p.scheduled_at)}</>}
                  </p>
                </div>
                {p.comments.length > 0 && (
                  <span className="flex items-center gap-1 text-[11px] text-gray-500"><MessageCircle size={12} /> {p.comments.length}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <main className={current ? '' : 'hidden lg:block'}>
        {!current && (
          <div className="grid h-full min-h-[320px] place-items-center rounded-2xl border border-dashed border-[#242424] text-sm text-gray-500">
            {groups.open.length ? 'Pick a post on the left to check it.' : 'All caught up — thank you!'}
          </div>
        )}
        {current && current.stage === 'idea' && (
          <IdeaView key={current.id} p={current} token={token} name={name} votes={ok.settings.idea_votes}
            onBack={() => setSel(null)} onDone={load} />
        )}
        {current && current.stage !== 'idea' && (
          <PostView key={current.id} p={current} token={token} name={name} onBack={() => setSel(null)} onDone={load} />
        )}
      </main>

      {suggesting && (
        <SuggestModal token={token} name={name} onClose={() => setSuggesting(false)}
          onDone={async () => { setSuggesting(false); await load() }} />
      )}
    </div>,
  )
}

function Thumb({ p }: { p: ReviewPost }) {
  const m = p.media[0]
  return (
    <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#1a1a1a]">
      {m && !m.mime.startsWith('video/')
        ? <img src={mediaUrl(m.path)} alt="" loading="lazy" className="h-full w-full object-cover" />
        : p.stage === 'idea' ? <Lightbulb size={18} className="text-violet-300" /> : null}
    </span>
  )
}

function Thread({ comments }: { comments: Comment[] }) {
  return (
    <ul className="space-y-2.5">
      {comments.map((c, i) => (
        <li key={i} className={`flex ${c.author_kind === 'client' ? 'justify-end' : ''}`}>
          <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
            c.author_kind === 'client' ? 'rounded-tr-sm bg-orange-500/15 text-orange-50' : 'rounded-tl-sm bg-[#1c1c1c] text-gray-100'}`}>
            <p className="mb-0.5 text-[11px] text-gray-500">{c.author_kind === 'client' ? c.name : `${c.name ?? 'JK Branding'} · JK Branding`} · {ago(c.created_at)}</p>
            {c.decision && <p className={`mb-0.5 text-[11px] font-semibold ${c.decision === 'approve' ? 'text-green-400' : 'text-amber-300'}`}>{c.decision === 'approve' ? '✓ Approved' : 'Asked for changes'}</p>}
            <p className="whitespace-pre-wrap break-words">{c.body}</p>
          </div>
        </li>
      ))}
      {comments.length === 0 && <li className="text-xs text-gray-500">No comments yet.</li>}
    </ul>
  )
}

function PostView({ p, token, name, onBack, onDone }: {
  p: ReviewPost
  token: string
  name: string
  onBack: () => void
  onDone: () => Promise<void>
}) {
  const [text, setText] = useState('')
  const [mode, setMode] = useState<'comment' | 'changes'>('comment')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [thanks, setThanks] = useState<string | null>(null)
  const open = p.client_state === 'open'

  async function act(kind: 'comment' | 'approve' | 'changes') {
    setBusy(true)
    setError(null)
    try {
      if (kind === 'comment') await postsApi.reviewComment(token, p.id, name, text)
      else await postsApi.reviewDecide(token, p.id, name, kind, text)
      setText('')
      setMode('comment')
      setThanks(kind === 'approve' ? 'Approved — thank you! We will schedule it.' : kind === 'changes' ? 'Got it. We will make the changes and send it again.' : null)
      await onDone()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <div>
        <button onClick={onBack} className="mb-3 flex items-center gap-1 text-sm text-gray-400 hover:text-white lg:hidden"><ArrowLeft size={15} /> All posts</button>
        <PostPreview kind={p.kind} media={p.media} when={p.scheduled_at} targets={p.targets} />
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{p.title || 'Post'}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-400"><CalendarDays size={14} /> Planned: {fmtWhen(p.scheduled_at)}</p>
        </div>

        {thanks && <p className="flex items-center gap-2 rounded-lg border border-green-900 bg-green-950/40 px-3 py-2 text-sm text-green-300"><CheckCircle2 size={15} /> {thanks}</p>}
        {!open && !thanks && (
          <p className={`rounded-lg px-3 py-2 text-sm ${p.client_state === 'done' ? 'bg-green-950/40 text-green-300' : 'bg-amber-950/40 text-amber-200'}`}>
            {p.client_state === 'done' ? 'You approved this post.' : 'You asked for changes. We will send it again when it is ready.'}
          </p>
        )}

        {open && (
          <div className="rounded-xl border border-[#242424] bg-[#151515] p-4">
            <p className="text-sm font-medium">Is this good to go?</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => act('approve')} disabled={busy}
                className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-500 disabled:opacity-50">
                <CheckCircle2 size={16} /> Approve
              </button>
              <button onClick={() => setMode(mode === 'changes' ? 'comment' : 'changes')}
                className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm ${
                  mode === 'changes' ? 'border-amber-500 text-amber-300' : 'border-[#2a2a2a] text-gray-200 hover:bg-[#1f1f1f]'}`}>
                <PencilLine size={16} /> Ask for changes
              </button>
            </div>
          </div>
        )}

        <section>
          <h3 className="mb-2 text-sm font-semibold">Comments</h3>
          <Thread comments={p.comments} />
          {p.client_state !== 'done' && (
            <div className="mt-3">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3}
                placeholder={mode === 'changes' ? 'What should we change? (e.g. make the logo bigger, change the price to ₹499)' : 'Write a comment or question…'}
                className={`w-full rounded-lg border bg-[#1a1a1a] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none ${
                  mode === 'changes' ? 'border-amber-600 focus:border-amber-500' : 'border-[#2a2a2a] focus:border-orange-500'}`} />
              {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
              <div className="mt-2 flex justify-end">
                {mode === 'changes' ? (
                  <button onClick={() => act('changes')} disabled={busy || !text.trim()}
                    className="flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-black hover:bg-amber-400 disabled:opacity-40">
                    {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send changes
                  </button>
                ) : (
                  <button onClick={() => act('comment')} disabled={busy || !text.trim()}
                    className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] px-4 py-2 text-sm text-gray-200 hover:bg-[#1f1f1f] disabled:opacity-40">
                    {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Comment
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

// An idea: what it is about, reference pictures, like / decline, comments.
function IdeaView({ p, token, name, votes, onBack, onDone }: {
  p: ReviewPost
  token: string
  name: string
  votes: boolean
  onBack: () => void
  onDone: () => Promise<void>
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(f: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await f()
      setText('')
      await onDone()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-400 hover:text-white lg:hidden"><ArrowLeft size={15} /> All ideas</button>
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-300"><Lightbulb size={19} /></span>
        <div>
          <h2 className="text-lg font-semibold">{p.title || 'Idea'}</h2>
          <p className="text-xs text-gray-500">{p.suggested_by ? `Suggested by ${p.suggested_by}` : 'An idea from JK Branding — not the final post yet'}</p>
        </div>
      </div>
      {p.caption && <p className="whitespace-pre-wrap rounded-xl border border-[#242424] bg-[#151515] p-4 text-sm leading-relaxed text-gray-200">{p.caption}</p>}
      {p.media.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {p.media.map((m) => (
            <div key={m.path} className="aspect-square overflow-hidden rounded-lg bg-black">
              {m.mime.startsWith('video/')
                ? <video src={mediaUrl(m.path)} className="h-full w-full object-cover" controls preload="metadata" />
                : <img src={mediaUrl(m.path)} alt="" className="h-full w-full object-cover" />}
            </div>
          ))}
        </div>
      )}
      {votes && !p.suggested_by && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-400">Do you like this idea?</span>
          <button onClick={() => run(() => postsApi.reviewIdeaVote(token, p.id, name, 'approve', text))} disabled={busy}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50 ${
              p.idea_vote === 'approve' ? 'bg-green-600 text-white' : 'border border-[#2a2a2a] text-gray-200 hover:bg-[#1f1f1f]'}`}>
            <ThumbsUp size={15} /> Like
          </button>
          <button onClick={() => run(() => postsApi.reviewIdeaVote(token, p.id, name, 'decline', text))} disabled={busy}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50 ${
              p.idea_vote === 'decline' ? 'bg-red-600 text-white' : 'border border-[#2a2a2a] text-gray-200 hover:bg-[#1f1f1f]'}`}>
            <ThumbsDown size={15} /> Decline
          </button>
        </div>
      )}
      <section>
        <h3 className="mb-2 text-sm font-semibold">Comments</h3>
        <Thread comments={p.comments} />
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Your thoughts on this idea…"
          className="mt-3 w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
        {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
        <div className="mt-2 flex justify-end">
          <button onClick={() => run(() => postsApi.reviewComment(token, p.id, name, text))} disabled={busy || !text.trim()}
            className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] px-4 py-2 text-sm text-gray-200 hover:bg-[#1f1f1f] disabled:opacity-40">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Comment
          </button>
        </div>
      </section>
    </div>
  )
}

function SuggestModal({ token, name, onClose, onDone }: { token: string; name: string; onClose: () => void; onDone: () => Promise<void> }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send() {
    setBusy(true)
    setError(null)
    try {
      await postsApi.reviewSuggest(token, name, title, body)
      await onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Suggest an idea"
        className="w-full space-y-4 bg-[#121212] p-5 sm:max-w-md sm:rounded-2xl sm:border sm:border-[#2a2a2a]">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-500/15 text-violet-300"><Lightbulb size={18} /></span>
          <h2 className="flex-1 font-semibold">Suggest an idea</h2>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-white"><X size={18} /></button>
        </div>
        <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus maxLength={120} placeholder="Your idea in a few words"
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2.5 text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} placeholder="Tell us more — offer, product, date, anything (optional)"
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2.5 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
        {error && <p className="text-sm text-red-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-gray-400 hover:text-white">Cancel</button>
          <button onClick={send} disabled={busy || title.trim().length < 3}
            className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-40">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send idea
          </button>
        </div>
      </div>
    </div>
  )
}

function Center({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto max-w-sm px-4 py-24 text-center">
      <AlertCircle size={36} className="mx-auto text-amber-400" />
      <p className="mt-3 font-medium">{title}</p>
      <p className="mt-2 text-sm text-gray-400">{text}</p>
    </div>
  )
}