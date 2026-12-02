import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle, ArrowLeft, Bell, ExternalLink, LayoutGrid, List, Loader2, MoreVertical, Pause, PauseCircle,
  Play, Plus, RefreshCw, Search, Trash2, Unplug, UserPlus, UserRound,
} from 'lucide-react'
import {
  connectFn, digitalApi, PLATFORM, startFacebook,
  type Account, type ConnectPlatform, type Platform, type WorkspaceDetail,
} from '../../lib/digital'
import { Avatar, ErrorLine, Modal, PlatformBadge, StatusChip } from './ui'
import InviteModal from './InviteModal'

/*
  Social profiles — two screens, like a scheduling tool:

    Manage   (default)  counts (All / Expired / Paused — click to filter),
                        network filter, search, cards or a list, ⋮ menu per
                        profile (open, check, pause, disconnect)
    Connect  (?add=1)   a tile per network, and on the right the profiles
                        already added, with "Back to Manage social profiles"

  Facebook comes back to ?tab=profiles&pick=… (DigitalHome shows the
  "which pages?" box), so ?add is dropped on the way out.
*/
type Act = 'check' | 'pause' | 'resume' | 'disconnect'

export default function ProfilesTab({ ws, onChanged }: { ws: WorkspaceDetail; onChanged: () => void }) {
  const [params, setParams] = useSearchParams()
  const adding = params.get('add') === '1' && ws.rights.connect
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  function setAdding(on: boolean) {
    const next = new URLSearchParams(params)
    if (on) next.set('add', '1')
    else next.delete('add')
    setParams(next)
  }

  async function act(a: Account, what: Act) {
    if (what === 'disconnect' && !window.confirm(
      `Disconnect ${a.name}? The CRM forgets its key at once. Posts waiting to go there will not go.`)) return
    setBusy(a.id)
    setError(null)
    try {
      if (what === 'check') {
        const r = await connectFn<{ status: string; last_error: string | null }>({ action: 'check', account_id: a.id })
        if (r.status === 'expired') setError(`${a.name}: the key no longer works. Connect it again.`)
      } else if (what === 'pause' || what === 'resume') {
        await digitalApi.pause(a.id, what === 'pause')
      } else {
        await digitalApi.disconnect(a.id)
      }
      onChanged()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const accounts = ws.accounts.filter((a) => a.status !== 'disconnected')
  return adding
    ? <ConnectScreen ws={ws} accounts={accounts} busy={busy} error={error} setError={setError} onAct={act}
        onBack={() => setAdding(false)} onChanged={onChanged} />
    : <ManageScreen ws={ws} accounts={accounts} busy={busy} error={error} onAct={act} onAdd={() => setAdding(true)} />
}

// ===========================================================================
// Manage
// ===========================================================================
type StatusFilter = 'all' | 'expired' | 'paused'

function ManageScreen({ ws, accounts, busy, error, onAct, onAdd }: {
  ws: WorkspaceDetail
  accounts: Account[]
  busy: string | null
  error: string | null
  onAct: (a: Account, what: Act) => void
  onAdd: () => void
}) {
  const [status, setStatus] = useState<StatusFilter>('all')
  const [net, setNet] = useState<Platform | ''>('')
  const [q, setQ] = useState('')
  const [asList, setAsList] = useState(false)
  const can = ws.rights.connect

  const expired = accounts.filter((a) => a.status === 'expired').length
  const paused = accounts.filter((a) => a.status === 'paused').length
  const nets = Array.from(new Set(accounts.map((a) => a.platform)))

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return accounts
      .filter((a) => status === 'all' || a.status === status)
      .filter((a) => !net || a.platform === net)
      .filter((a) => !s || `${a.name} ${a.username ?? ''}`.toLowerCase().includes(s))
  }, [accounts, status, net, q])

  const tiles: { key: StatusFilter; label: string; n: number; icon: typeof UserRound; tone: string }[] = [
    { key: 'all', label: 'All profiles', n: accounts.length, icon: UserRound, tone: 'bg-orange-500/15 text-orange-400' },
    { key: 'expired', label: 'Expired', n: expired, icon: AlertCircle, tone: 'bg-red-500/15 text-red-400' },
    { key: 'paused', label: 'Paused', n: paused, icon: PauseCircle, tone: 'bg-violet-500/15 text-violet-300' },
  ]

  return (
    <div className="overflow-hidden rounded-2xl border border-[#242424] bg-[#121212]">
      <div className="flex flex-wrap items-center gap-3 border-b border-[#222] px-5 py-4">
        <UserRound size={20} className="text-orange-400" />
        <h2 className="flex-1 text-lg font-semibold text-white">Manage social profiles</h2>
        <span className="text-xs text-gray-500">{accounts.filter((a) => a.status === 'connected').length} connected</span>
        {can && (
          <button onClick={onAdd}
            className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400">
            <Plus size={16} /> Connect profiles
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-[#222] px-5 py-3">
        <p className="mr-auto text-sm font-medium text-white">Connected profiles <span className="text-gray-500">({accounts.length})</span></p>
        <select value={net} onChange={(e) => setNet(e.target.value as Platform | '')}
          className="rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-gray-200 focus:border-orange-500 focus:outline-none">
          <option value="">All networks</option>
          {nets.map((p) => <option key={p} value={p}>{PLATFORM[p].label}</option>)}
        </select>
        <div className="relative w-full sm:w-56">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search profiles"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] py-2 pl-8 pr-3 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
        </div>
        <div className="flex rounded-lg border border-[#2a2a2a] p-0.5">
          <button onClick={() => setAsList(false)} aria-label="Cards"
            className={`rounded-md p-1.5 ${!asList ? 'bg-orange-500/15 text-orange-400' : 'text-gray-500 hover:text-white'}`}><LayoutGrid size={16} /></button>
          <button onClick={() => setAsList(true)} aria-label="List"
            className={`rounded-md p-1.5 ${asList ? 'bg-orange-500/15 text-orange-400' : 'text-gray-500 hover:text-white'}`}><List size={16} /></button>
        </div>
      </div>

      <div className="space-y-5 p-5">
        <ErrorLine text={error} />

        <div className="grid gap-3 sm:grid-cols-3">
          {tiles.map((t) => {
            const Icon = t.icon
            const on = status === t.key
            return (
              <button key={t.key} onClick={() => setStatus(t.key)}
                className={`rounded-xl border bg-[#161616] p-4 text-left transition ${
                  on ? 'border-orange-500/60 shadow-[inset_0_3px_0_0_#f97316]' : 'border-[#242424] hover:border-[#3a3a3a]'}`}>
                <span className="flex items-center gap-2 text-xs text-gray-400">
                  <span className={`grid h-7 w-7 place-items-center rounded-lg ${t.tone}`}><Icon size={14} /></span>
                  {t.label}
                </span>
                <span className={`mt-2 block text-3xl font-bold ${t.key === 'expired' && t.n ? 'text-red-400' : 'text-white'}`}>{t.n}</span>
              </button>
            )
          })}
        </div>

        {accounts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#2a2a2a] px-6 py-14 text-center">
            <p className="text-base font-semibold text-white">No profile connected yet</p>
            <p className="mt-1 text-sm text-gray-500">Connect the client's Facebook page or Instagram — yourself, or by sending them a link.</p>
            {can && (
              <button onClick={onAdd}
                className="mx-auto mt-5 flex items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-black hover:bg-orange-400">
                <Plus size={16} /> Connect profiles
              </button>
            )}
          </div>
        ) : shown.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">No profile matches.</p>
        ) : asList ? (
          <div className="overflow-x-auto rounded-xl border border-[#242424]">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-[#161616] text-left text-xs text-gray-500">
                <tr><th className="px-4 py-2.5 font-medium">Profile</th><th className="px-4 py-2.5 font-medium">Added</th><th className="px-4 py-2.5 font-medium">Status</th><th className="w-10" /></tr>
              </thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id} className="border-t border-[#1f1f1f]">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar src={a.picture_url} platform={a.platform} name={a.name} />
                        <div className="min-w-0">
                          <p className="truncate text-white">{a.name}</p>
                          <p className="text-[11px] text-gray-500">{PLATFORM[a.platform].label}{a.username ? ` · @${a.username}` : ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-gray-400"><Via a={a} /></td>
                    <td className="px-4 py-2.5"><StatusChip status={a.status} /></td>
                    <td className="pr-3">{can && <Menu a={a} busy={busy === a.id} onAct={onAct} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {shown.map((a) => (
              <div key={a.id} className="flex flex-col rounded-xl border border-[#242424] bg-[#161616] p-4">
                <div className="flex items-start gap-3">
                  <Avatar src={a.picture_url} platform={a.platform} name={a.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white" title={a.name}>{a.name}</p>
                    <p className="flex items-center gap-1 truncate text-[11px] text-gray-500">
                      {PLATFORM[a.platform].label}
                      {a.url && <a href={a.url} target="_blank" rel="noreferrer" className="hover:text-orange-400" aria-label="Open"><ExternalLink size={11} /></a>}
                    </p>
                  </div>
                  {can && <Menu a={a} busy={busy === a.id} onAct={onAct} />}
                </div>
                {a.status === 'expired' && a.last_error && <p className="mt-2 line-clamp-2 text-[11px] text-red-300">{a.last_error}</p>}
                <div className="mt-4 flex items-center gap-2 border-t border-[#1f1f1f] pt-3">
                  <span className="min-w-0 flex-1 truncate text-[11px] text-gray-500">
                    {a.mode === 'notify' ? <span className="flex items-center gap-1"><Bell size={11} /> Reminder · by hand</span> : <Via a={a} />}
                  </span>
                  <StatusChip status={a.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Via({ a }: { a: Account }) {
  const who = a.connected_fb_name ?? a.connected_by_name
  const how = a.connected_via === 'client_link' ? 'Client by link' : a.connected_via === 'manual' ? 'Added by hand' : 'By the team'
  return <span title={new Date(a.connected_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}>{how}{who ? ` · ${who}` : ''}</span>
}

// The ⋮ menu on a profile.
function Menu({ a, busy, onAct }: { a: Account; busy: boolean; onAct: (a: Account, what: Act) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const item = 'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[#222]'
  const go = (w: Act) => { setOpen(false); onAct(a, w) }
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(!open)} aria-label="More" disabled={busy}
        className="grid h-8 w-8 place-items-center rounded-lg text-gray-400 hover:bg-[#222] hover:text-white disabled:opacity-50">
        {busy ? <Loader2 size={15} className="animate-spin" /> : <MoreVertical size={16} />}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-xl border border-[#2a2a2a] bg-[#181818] py-1 shadow-2xl">
          {a.url && <a href={a.url} target="_blank" rel="noreferrer" className={`${item} text-gray-200`}><ExternalLink size={14} /> Open</a>}
          {a.mode === 'direct' && <button onClick={() => go('check')} className={`${item} text-gray-200`}><RefreshCw size={14} /> Check connection</button>}
          {a.status === 'connected' && <button onClick={() => go('pause')} className={`${item} text-gray-200`}><Pause size={14} /> Pause</button>}
          {a.status === 'paused' && <button onClick={() => go('resume')} className={`${item} text-gray-200`}><Play size={14} /> Resume</button>}
          <button onClick={() => go('disconnect')} className={`${item} text-red-400`}><Unplug size={14} /> Disconnect</button>
        </div>
      )}
    </div>
  )
}

// ===========================================================================
// Connect
// ===========================================================================
type Tile = {
  key: string
  name: string
  sub: string
  dot: Platform | null
  logo?: string            // letter for networks with no badge yet
  tone: string             // card colour
  soon?: boolean
}

const TILES: Tile[] = [
  { key: 'facebook', name: 'Facebook', sub: 'Page, Group or Profile', dot: 'facebook_page', tone: 'border-[#1877f2]/30 bg-[#1877f2]/10 hover:border-[#1877f2]/70' },
  { key: 'instagram', name: 'Instagram', sub: 'Business or Personal', dot: 'instagram_business', tone: 'border-[#dd2a7b]/30 bg-[#dd2a7b]/10 hover:border-[#dd2a7b]/70' },
  { key: 'threads', name: 'Threads', sub: 'Profile', dot: 'threads', tone: 'border-[#333] bg-[#1a1a1a]', soon: true },
  { key: 'linkedin', name: 'LinkedIn', sub: 'Company or Profile', dot: null, logo: 'in', tone: 'border-[#0a66c2]/25 bg-[#0a66c2]/5', soon: true },
  { key: 'gbp', name: 'Google Business', sub: 'Profile', dot: null, logo: 'G', tone: 'border-[#fbbc04]/25 bg-[#fbbc04]/5', soon: true },
  { key: 'youtube', name: 'YouTube', sub: 'Channel', dot: null, logo: '▶', tone: 'border-[#ff0000]/25 bg-[#ff0000]/5', soon: true },
  { key: 'x', name: 'X (Twitter)', sub: 'Profile', dot: null, logo: 'X', tone: 'border-[#333] bg-[#1a1a1a]', soon: true },
  { key: 'pinterest', name: 'Pinterest', sub: 'Board', dot: null, logo: 'P', tone: 'border-[#e60023]/25 bg-[#e60023]/5', soon: true },
]

// What each tile offers once clicked.
const CHOICES: Record<string, { platform: Platform; how: 'connect' | 'manual'; text: string }[]> = {
  facebook: [
    { platform: 'facebook_page', how: 'connect', text: 'Posts go out from the CRM. Log in to Facebook and pick the page.' },
    { platform: 'facebook_group', how: 'manual', text: 'Meta lets no app post to groups. The team gets a reminder to post by hand.' },
    { platform: 'facebook_profile', how: 'manual', text: 'Apps cannot post to a personal profile. Reminder to post by hand.' },
  ],
  instagram: [
    { platform: 'instagram_business', how: 'connect', text: 'Business or Creator account linked to a Facebook page. Posts go out from the CRM.' },
    { platform: 'instagram_personal', how: 'manual', text: 'A personal account cannot be posted to by an app. Reminder to post by hand.' },
  ],
}

function ConnectScreen({ ws, accounts, busy, error, setError, onAct, onBack, onChanged }: {
  ws: WorkspaceDetail
  accounts: Account[]
  busy: string | null
  error: string | null
  setError: (e: string | null) => void
  onAct: (a: Account, what: Act) => void
  onBack: () => void
  onChanged: () => void
}) {
  const [choose, setChoose] = useState<string | null>(null)
  const [manual, setManual] = useState<Platform | null>(null)
  const [inviting, setInviting] = useState(false)
  const [opening, setOpening] = useState<Platform | null>(null)

  async function connectNow(p: ConnectPlatform) {
    setOpening(p)
    setError(null)
    try {
      await startFacebook({ workspaceId: ws.id, platforms: [p], returnPath: `/digital?ws=${ws.id}&tab=profiles` })
    } catch (e) {
      setError((e as Error).message)
      setOpening(null)
    }
  }

  // Grouped for the right-hand list.
  const groups = [
    { label: 'Facebook pages / groups', list: accounts.filter((a) => a.platform.startsWith('facebook')) },
    { label: 'Instagram', list: accounts.filter((a) => a.platform.startsWith('instagram')) },
    { label: 'Other', list: accounts.filter((a) => !a.platform.startsWith('facebook') && !a.platform.startsWith('instagram')) },
  ].filter((g) => g.list.length)

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="rounded-2xl border border-[#242424] bg-[#121212] p-5">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <button onClick={onBack} className="grid h-9 w-9 place-items-center rounded-lg border border-[#2a2a2a] text-gray-300 hover:text-white" aria-label="Back">
            <ArrowLeft size={16} />
          </button>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-white">Connect a profile</h2>
            <p className="text-xs text-gray-500">Admin of the page? Connect it yourself. If not, send the client a link.</p>
          </div>
          <button onClick={() => setInviting(true)}
            className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400">
            <UserPlus size={16} /> Invite client to add
          </button>
        </div>

        <ErrorLine text={error} />

        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
          {TILES.map((t) => (
            <button key={t.key} disabled={t.soon || opening !== null} onClick={() => setChoose(t.key)}
              className={`relative flex flex-col items-center gap-2 rounded-2xl border px-3 py-7 text-center transition ${t.tone} ${
                t.soon ? 'cursor-not-allowed opacity-45' : 'hover:-translate-y-0.5'}`}>
              {!t.soon && <Plus size={16} className="absolute left-3 top-3 text-gray-500" />}
              {t.soon && <span className="absolute right-3 top-3 rounded bg-[#222] px-1.5 py-0.5 text-[10px] text-gray-400">Soon</span>}
              {t.dot
                ? <PlatformBadge platform={t.dot} />
                : <span className="grid h-8 w-8 place-items-center rounded-full bg-[#2a2a2a] text-xs font-bold text-gray-300">{t.logo}</span>}
              <span className="text-sm font-semibold text-white">{t.name}</span>
              <span className="text-[11px] text-gray-500">{t.sub}</span>
            </button>
          ))}
        </div>
      </section>

      <aside className="flex max-h-[calc(100dvh-180px)] flex-col rounded-2xl border border-[#242424] bg-[#121212] lg:sticky lg:top-4">
        <div className="border-b border-[#222] px-5 py-4">
          <h3 className="font-semibold text-white">Your profiles</h3>
          <p className="mt-0.5 text-xs text-gray-500">Already added for {ws.name}</p>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {groups.length === 0 && <p className="py-6 text-center text-sm text-gray-500">None yet. Pick a network on the left.</p>}
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-2 text-xs font-medium text-gray-400">{g.label}</p>
              <ul className="space-y-2">
                {g.list.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl border border-[#242424] bg-[#161616] p-2.5">
                    <Avatar src={a.picture_url} platform={a.platform} name={a.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-white">{a.name}</p>
                      <p className="truncate text-[11px] text-gray-500">{PLATFORM[a.platform].label}{a.status !== 'connected' && ` · ${a.status}`}</p>
                    </div>
                    <button onClick={() => onAct(a, 'disconnect')} disabled={busy === a.id} aria-label={`Remove ${a.name}`}
                      className="grid h-8 w-8 place-items-center rounded-lg bg-[#1f1f1f] text-gray-400 hover:bg-red-950/50 hover:text-red-400 disabled:opacity-50">
                      {busy === a.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-[#222] p-4">
          <button onClick={onBack} className="w-full rounded-lg bg-orange-500 py-2.5 text-sm font-semibold text-black hover:bg-orange-400">
            Back to Manage social profiles
          </button>
        </div>
      </aside>

      {choose && CHOICES[choose] && (
        <Modal title={`Add ${TILES.find((t) => t.key === choose)?.name}`} sub="What kind of account?" onClose={() => setChoose(null)}>
          <div className="space-y-2">
            {CHOICES[choose].map((c) => (
              <button key={c.platform} disabled={opening !== null}
                onClick={() => {
                  if (c.how === 'connect') void connectNow(c.platform as ConnectPlatform)
                  else { setChoose(null); setManual(c.platform) }
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-[#2a2a2a] bg-[#161616] p-3 text-left hover:border-orange-500/60 disabled:opacity-60">
                <PlatformBadge platform={c.platform} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-medium text-white">
                    {PLATFORM[c.platform].label}
                    {c.how === 'manual' && <span className="rounded bg-[#222] px-1.5 py-0.5 text-[10px] text-gray-400">by hand</span>}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-gray-500">{c.text}</span>
                </span>
                {opening === c.platform ? <Loader2 size={16} className="animate-spin text-orange-400" /> : <Plus size={16} className="text-gray-500" />}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {inviting && <InviteModal ws={ws} onClose={() => setInviting(false)} />}
      {manual && <ManualAdd ws={ws} platform={manual} onClose={() => setManual(null)} onSaved={() => { setManual(null); onChanged() }} />}
    </div>
  )
}

function ManualAdd({ ws, platform, onClose, onSaved }: { ws: WorkspaceDetail; platform: Platform; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await digitalApi.addManual(ws.id, platform, name.trim(), url.trim())
      onSaved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const inputCls = 'w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none'
  return (
    <Modal
      title={`Add ${PLATFORM[platform].label}`}
      sub="Meta lets no app post here. The team gets a reminder at the post time."
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-gray-400 hover:text-white">Cancel</button>
          <button onClick={save} disabled={busy || name.trim().length < 2}
            className="flex items-center gap-1.5 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-50">
            <Plus size={15} /> {busy ? 'Adding…' : 'Add'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <ErrorLine text={error} />
        <label className="block">
          <span className="mb-1.5 block text-xs text-gray-400">Name *</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="e.g. Rajkot Business Network" autoFocus />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs text-gray-400">Link</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} placeholder="https://facebook.com/groups/…" inputMode="url" />
        </label>
      </div>
    </Modal>
  )
}