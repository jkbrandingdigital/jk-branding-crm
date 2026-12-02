import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft, CalendarCheck, CheckCircle2, Clock, Eye, Info, Lightbulb, Loader2, Lock, PenLine, Plus, Save,
  Settings, ShieldCheck, Trash2, UserCheck, Users, Workflow as WorkflowIcon, X, Zap,
} from 'lucide-react'
import { digitalApi, type Person } from '../../lib/digital'
import { STEP_COLOR, wfApi, type OnMiss, type StepColor, type StepKind, type WfSettings, type WfStep, type Workflow } from '../../lib/digitalPosts'
import { ErrorLine } from './ui'

/*
  Workflow Builder — how new posts get reviewed and signed off, for every
  client (Digital_DG8c). Two tabs:

    Workflow   the steps, top to bottom, on a dotted board. Ideas (switch),
               Writing, your own steps (+ Add stage between any two),
               Manager review and Client review (switch + gear), Approved.
               A red dashed line shows where "Send back" goes (Writing).
    Settings   client approval by default, and what the client sees on the
               review link (ideas, likes, suggestions)

  Only the Digital Head (digital_publish) or workspace managers change it;
  everyone else sees it read-only. Timeouts and "escalate / hold on miss"
  are saved now and acted on by the publisher (DG9).
*/
const KIND_ICON: Record<StepKind, typeof PenLine> = {
  idea: Lightbulb, work: PenLine, review: CheckCircle2, client: UserCheck, final: CalendarCheck,
}
const KIND_TEXT: Record<'work' | 'review' | 'client', string> = {
  work: 'Work: the people on it finish the work and send the post on. Nothing waits on them.',
  review: 'Review: the post waits here until someone on it (or the Digital Head) approves it or sends it back to Writing.',
  client: 'Client review: the client approves or asks for changes on the review link.',
}
const COLORS: StepColor[] = ['blue', 'orange', 'cyan', 'green', 'purple', 'red', 'amber', 'pink']

export default function WorkflowBuilder({ wf, onBack, onChanged }: {
  wf: Workflow | null
  onBack: () => void
  onChanged: () => Promise<void>
}) {
  const [tab, setTab] = useState<'flow' | 'settings'>('flow')
  return (
    <div className="mx-auto max-w-6xl overflow-hidden rounded-2xl border border-[#242424] bg-[#121212]">
      <div className="flex items-center gap-3 border-b border-[#222] px-5 py-4">
        <button onClick={onBack} aria-label="Back" className="grid h-9 w-9 place-items-center rounded-lg border border-[#2a2a2a] text-gray-300 hover:text-white">
          <ArrowLeft size={16} />
        </button>
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-orange-500/15 text-orange-400"><WorkflowIcon size={20} /></span>
        <div>
          <h1 className="text-lg font-semibold text-white">Workflow Builder</h1>
          <p className="text-xs text-gray-500">How new posts get reviewed and signed off — the same for every client</p>
        </div>
      </div>
      <div className="flex justify-center gap-6 border-b border-[#222]">
        {([['flow', 'Workflow'], ['settings', 'Settings']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-2 py-3 text-sm ${tab === k ? 'border-orange-500 font-semibold text-orange-300' : 'border-transparent text-gray-400 hover:text-white'}`}>
            {l}
          </button>
        ))}
      </div>
      <div className="bg-[radial-gradient(#262626_1px,transparent_1px)] [background-size:18px_18px]">
        {!wf && <p className="py-16 text-center"><Loader2 className="mx-auto animate-spin text-gray-500" /></p>}
        {wf && tab === 'flow' && <Board wf={wf} onChanged={onChanged} />}
        {wf && tab === 'settings' && <SettingsTab wf={wf} onChanged={onChanged} />}
      </div>
    </div>
  )
}

// ===========================================================================
// The board
// ===========================================================================
function Board({ wf, onChanged }: { wf: Workflow; onChanged: () => Promise<void> }) {
  const steps = [...wf.stages].sort((a, b) => a.position - b.position)
  const [edit, setEdit] = useState<{ step: WfStep | null; after: string | null } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const can = wf.can_edit

  // Where "Send back" lines start and end — measured from the cards.
  const box = useRef<HTMLDivElement>(null)
  const cards = useRef<Record<string, HTMLDivElement | null>>({})
  const [lines, setLines] = useState<{ y1: number; y2: number; x: number; key: string }[]>([])
  const measure = useCallback(() => {
    const root = box.current
    const w = cards.current?.['writing']
    if (!root || !w) return
    const r = root.getBoundingClientRect()
    const wr = w.getBoundingClientRect()
    const back = steps.filter((s) => s.enabled && (s.kind === 'review' || s.kind === 'client'))
    setLines(back.map((s, i) => {
      const el = cards.current?.[s.key]
      const er = el?.getBoundingClientRect()
      return { key: s.key, x: wr.left - r.left, y1: (er ? er.top + er.height / 2 : 0) - r.top, y2: wr.top + wr.height / 2 - r.top + i * 6 }
    }).filter((l) => l.y1 > 0))
  }, [steps.map((s) => `${s.key}${s.enabled}${s.position}`).join()]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { measure() }, [measure])
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  async function toggle(s: WfStep) {
    setBusy(s.key)
    setError(null)
    try {
      await wfApi.toggle(s.key, !s.enabled)
      await onChanged()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="px-4 py-8">
      {!can && (
        <p className="mx-auto mb-5 flex max-w-md items-center justify-center gap-2 rounded-lg bg-[#161616] px-3 py-2 text-xs text-gray-400">
          <Lock size={13} /> Only the Digital Head can change the workflow.
        </p>
      )}
      <div className="mx-auto mb-4 max-w-md"><ErrorLine text={error} /></div>
      <div ref={box} className="relative mx-auto max-w-[480px]">
        {/* Send-back lines */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <defs>
            <marker id="wf-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="#ef4444" />
            </marker>
          </defs>
          {lines.map((l, i) => {
            const bend = 46 + i * 16
            return (
              <g key={l.key}>
                <path d={`M ${l.x} ${l.y1} C ${l.x - bend} ${l.y1}, ${l.x - bend} ${l.y2}, ${l.x - 2} ${l.y2}`}
                  fill="none" stroke="#ef4444" strokeWidth="1.6" strokeDasharray="5 5" markerEnd="url(#wf-arrow)" opacity="0.8" />
                {i === 0 && (
                  <text x={l.x - bend + 6} y={(l.y1 + l.y2) / 2} fill="#ef4444" fontSize="10" fontWeight="700"
                    transform={`rotate(-90 ${l.x - bend + 6} ${(l.y1 + l.y2) / 2})`} textAnchor="middle" letterSpacing="1">SEND BACK</text>
                )}
              </g>
            )
          })}
        </svg>

        {steps.map((s, i) => (
          <div key={s.key}>
            <div ref={(el) => { if (cards.current) cards.current[s.key] = el }}>
              <StepCard s={s} can={can} busy={busy === s.key}
                onEdit={() => setEdit({ step: s, after: null })}
                onToggle={['idea', 'internal_review', 'client_review'].includes(s.key) ? () => toggle(s) : undefined} />
            </div>
            {i < steps.length - 1 && (
              <div className="flex flex-col items-center py-1.5">
                <span className="h-4 w-px bg-[#333]" />
                {can ? (
                  <button onClick={() => setEdit({ step: null, after: s.key })}
                    className="my-1 flex items-center gap-1.5 rounded-full border border-dashed border-[#3a3a3a] bg-[#151515] px-3 py-1 text-xs text-gray-400 hover:border-orange-500/60 hover:text-orange-300">
                    <Plus size={12} /> Add stage
                  </button>
                ) : null}
                <span className="h-4 w-px bg-[#333]" />
                <span className="-mt-1 text-[8px] leading-none text-[#444]">▼</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {edit && (
        <StepModal step={edit.step} after={edit.after} onClose={() => setEdit(null)}
          onSaved={async () => { setEdit(null); await onChanged() }} />
      )}
    </div>
  )
}

function StepCard({ s, can, busy, onEdit, onToggle }: {
  s: WfStep
  can: boolean
  busy: boolean
  onEdit: () => void
  onToggle?: () => void
}) {
  const c = STEP_COLOR[s.color]
  const Icon = KIND_ICON[s.kind]
  const off = !s.enabled
  const people = s.assignees.map((a) => a.full_name).join(', ')
  return (
    <div className={`relative flex overflow-hidden rounded-2xl border bg-[#161616] shadow-xl shadow-black/40 transition ${
      off ? 'border-dashed border-[#2a2a2a] opacity-55' : 'border-[#2a2a2a]'}`}>
      <div className={`flex w-20 shrink-0 items-center justify-center bg-gradient-to-br ${c.soft} to-transparent`}>
        <span className={`grid h-11 w-11 place-items-center rounded-xl ${c.icon}`}><Icon size={19} /></span>
      </div>
      <div className="min-w-0 flex-1 space-y-1 px-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-white">{s.name}</span>
          {s.kind === 'idea' && <span className="rounded-md border border-[#333] px-1.5 text-[10px] text-gray-400">Optional</span>}
          {!s.builtin && <span className="rounded-md bg-[#222] px-1.5 text-[10px] text-gray-400">{s.kind === 'review' ? 'Review' : 'Work'}</span>}
          {off && <span className="rounded-md bg-[#222] px-1.5 text-[10px] text-gray-400">Off</span>}
          {s.posts > 0 && <span className="rounded-md bg-orange-500/15 px-1.5 text-[10px] text-orange-300">{s.posts} post{s.posts === 1 ? '' : 's'}</span>}
        </div>
        {s.kind === 'idea' && <p className="flex items-center gap-1.5 text-xs text-gray-400"><Info size={12} /> Collect content ideas here before writing</p>}
        {(s.kind === 'work' || s.kind === 'review') && (
          <p className="flex items-center gap-1.5 text-xs text-gray-400">
            <Users size={12} /> {people || (s.kind === 'review' ? 'Digital Head' : 'The post’s writer')}
          </p>
        )}
        {s.kind === 'client' && <p className="flex items-center gap-1.5 text-xs text-gray-400"><Users size={12} /> Client (review link)</p>}
        {s.kind === 'review' && s.timeout_hours && (
          <p className="flex items-center gap-1.5 text-xs text-gray-400"><Clock size={12} /> {s.timeout_hours} hours to act</p>
        )}
        {s.kind === 'client' && s.lead_days != null && (
          <p className="flex items-center gap-1.5 text-xs text-gray-400"><Clock size={12} /> {s.lead_days} day{s.lead_days === 1 ? '' : 's'} before publish</p>
        )}
        {s.kind === 'final' && <p className="flex items-center gap-1.5 text-xs text-gray-400"><Lock size={12} /> All approvals cleared — ready to schedule</p>}
        {s.on_miss !== 'none' && (s.kind === 'review' || s.kind === 'client') && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
            <Zap size={11} /> {s.on_miss === 'escalate' ? 'Escalate on miss' : 'Hold on miss'}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 pr-4">
        {onToggle && can && <Switch on={s.enabled} busy={busy} onClick={onToggle} label={`${s.name} on or off`} />}
        {can && s.kind !== 'idea' && (
          <button onClick={onEdit} aria-label={`Settings for ${s.name}`}
            className="grid h-9 w-9 place-items-center rounded-lg text-gray-400 hover:bg-[#222] hover:text-white"><Settings size={17} /></button>
        )}
        {can && s.kind === 'idea' && (
          <button onClick={onEdit} aria-label="Rename ideas" className="grid h-9 w-9 place-items-center rounded-lg text-gray-500 hover:bg-[#222] hover:text-white"><Settings size={15} /></button>
        )}
      </div>
    </div>
  )
}

function Switch({ on, busy, onClick, label }: { on: boolean; busy?: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} disabled={busy} role="switch" aria-checked={on} aria-label={label}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${on ? 'bg-orange-500' : 'bg-[#333]'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  )
}

// ===========================================================================
// Step settings
// ===========================================================================
function StepModal({ step, after, onClose, onSaved }: {
  step: WfStep | null
  after: string | null
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const isNew = !step
  const [name, setName] = useState(step?.name ?? '')
  const [kind, setKind] = useState<StepKind>(step?.kind ?? 'work')
  const [color, setColor] = useState<StepColor>(step?.color ?? 'pink')
  const [people, setPeople] = useState<string[]>(step?.assignees.map((a) => a.id) ?? [])
  const [timeout, setTimeoutH] = useState<number | null>(step?.timeout_hours ?? (isNew ? 24 : null))
  const [lead, setLead] = useState<number | null>(step?.lead_days ?? 2)
  const [onMiss, setOnMiss] = useState<OnMiss>(step?.on_miss ?? 'escalate')
  const [staff, setStaff] = useState<Person[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const locked = !!step?.builtin            // built-in steps keep their type
  const typeKind = kind === 'idea' || kind === 'final' ? null : kind

  useEffect(() => { digitalApi.staff().then(setStaff).catch(() => setStaff([])) }, [])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await wfApi.saveStep({
        key: step?.key ?? null, after, name, kind, color, assignees: people,
        timeout: kind === 'review' ? timeout : null, lead: kind === 'client' ? lead : null,
        onMiss: kind === 'review' || kind === 'client' ? onMiss : 'none',
      })
      await onSaved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  async function remove() {
    if (!step) return
    setBusy(true)
    setError(null)
    try {
      await wfApi.removeStep(step.key)
      await onSaved()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const Icon = KIND_ICON[kind]
  const sel = 'w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none'
  const head = 'mb-2 block text-sm font-medium text-gray-200'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Step settings"
        className="flex max-h-[100dvh] w-full flex-col overflow-hidden bg-[#121212] sm:max-h-[92vh] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-[#2a2a2a]">
        <div className="flex items-center gap-3 border-b border-[#222] px-5 py-4">
          <span className={`grid h-11 w-11 place-items-center rounded-xl ${STEP_COLOR[color].icon}`}><Icon size={19} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold text-white">{name || 'New stage'}</h2>
            <p className="text-xs text-gray-500">{kind === 'idea' ? 'Ideas' : kind === 'final' ? 'Last step' : kind === 'client' ? 'Client review' : kind === 'review' ? 'Review stage' : 'Work stage'} · Settings</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-gray-400 hover:text-white"><X size={18} /></button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div>
            <label className={head} htmlFor="wf-name">Stage name</label>
            <input id="wf-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus
              placeholder="e.g. Design check" className={sel} />
          </div>

          {typeKind && (
            <div>
              <span className={head}>Stage type</span>
              <div className="flex rounded-lg border border-[#2a2a2a] p-0.5">
                {(['work', 'review', 'client'] as const).map((k) => {
                  const disabled = locked ? k !== kind : k === 'client'
                  return (
                    <button key={k} type="button" disabled={disabled} onClick={() => setKind(k)}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-sm ${
                        kind === k ? 'bg-orange-500/15 font-semibold text-orange-300' : 'text-gray-400 hover:text-white'} disabled:cursor-not-allowed disabled:opacity-35`}>
                      {k === 'work' ? <PenLine size={14} /> : k === 'review' ? <CheckCircle2 size={14} /> : <UserCheck size={14} />}
                      {k === 'work' ? 'Work' : k === 'review' ? 'Review' : 'Client review'}
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 rounded-lg bg-[#171717] px-3 py-2 text-xs text-gray-400">{KIND_TEXT[typeKind]}</p>
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <span className={head}>Stage colour</span>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => setColor(c)} aria-label={c}
                    className={`h-7 w-7 rounded-full ${STEP_COLOR[c].swatch} ${color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#121212]' : ''}`} />
                ))}
              </div>
            </div>
            {(kind === 'work' || kind === 'review') && (
              <div>
                <span className={head}>{kind === 'review' ? 'Who approves' : 'Who works on it'}</span>
                <PeoplePicker staff={staff} value={people} onChange={setPeople}
                  empty={kind === 'review' ? 'Nobody picked — the Digital Head approves' : 'Nobody picked — the post’s writer'} />
              </div>
            )}
          </div>

          {kind === 'review' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={head} htmlFor="wf-timeout">Time to act</label>
                <select id="wf-timeout" value={timeout ?? ''} onChange={(e) => setTimeoutH(e.target.value ? Number(e.target.value) : null)} className={sel}>
                  <option value="">No limit</option>
                  {[4, 8, 12, 24, 48, 72].map((h) => <option key={h} value={h}>{h} hours</option>)}
                </select>
              </div>
              <div>
                <label className={head} htmlFor="wf-miss">If time runs out</label>
                <select id="wf-miss" value={onMiss} onChange={(e) => setOnMiss(e.target.value as OnMiss)} className={sel}>
                  <option value="none">Do nothing</option>
                  <option value="escalate">Escalate to the Digital Head</option>
                </select>
              </div>
            </div>
          )}
          {kind === 'client' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={head} htmlFor="wf-lead">Client must approve</label>
                <select id="wf-lead" value={lead ?? ''} onChange={(e) => setLead(e.target.value ? Number(e.target.value) : null)} className={sel}>
                  <option value="">Any time before publish</option>
                  {[1, 2, 3, 5, 7, 10, 14].map((d) => <option key={d} value={d}>{d} day{d === 1 ? '' : 's'} before publish</option>)}
                </select>
              </div>
              <div>
                <label className={head} htmlFor="wf-cmiss">If the client has not answered</label>
                <select id="wf-cmiss" value={onMiss} onChange={(e) => setOnMiss(e.target.value as OnMiss)} className={sel}>
                  <option value="hold">Hold — do not publish</option>
                  <option value="escalate">Tell the Digital Head</option>
                  <option value="none">Do nothing</option>
                </select>
              </div>
            </div>
          )}
          {(kind === 'review' || kind === 'client') && (
            <p className="text-[11px] text-gray-500">Time limits are saved now and start working with scheduled publishing (after Meta).</p>
          )}
          <ErrorLine text={error} />
        </div>

        <div className="flex items-center gap-2 border-t border-[#222] px-5 py-3">
          {step && !step.builtin && (asking ? (
            <span className="flex items-center gap-2 text-sm">
              <span className="text-amber-300">Remove this stage?</span>
              <button onClick={remove} disabled={busy} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500">Remove</button>
              <button onClick={() => setAsking(false)} className="text-xs text-gray-400 hover:text-white">Keep</button>
            </span>
          ) : (
            <button onClick={() => setAsking(true)} className="flex items-center gap-1.5 rounded-lg border border-red-900/70 px-3 py-2 text-sm text-red-400 hover:bg-red-950/40">
              <Trash2 size={14} /> Delete stage
            </button>
          ))}
          <button onClick={save} disabled={busy || !name.trim()}
            className="ml-auto flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-50">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {isNew ? 'Add stage' : 'Save stage'}
          </button>
        </div>
      </div>
    </div>
  )
}

function PeoplePicker({ staff, value, onChange, empty }: {
  staff: Person[] | null
  value: string[]
  onChange: (v: string[]) => void
  empty: string
}) {
  if (staff === null) return <p className="text-xs text-gray-500">Loading…</p>
  const picked = staff.filter((p) => value.includes(p.id))
  const rest = staff.filter((p) => !value.includes(p.id))
  return (
    <div className="space-y-2">
      <div className="flex min-h-[38px] flex-wrap gap-1.5 rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] p-1.5">
        {picked.length === 0 && <span className="px-1.5 py-1 text-xs text-gray-500">{empty}</span>}
        {picked.map((p) => (
          <span key={p.id} className="flex items-center gap-1 rounded-md bg-orange-500/15 px-2 py-0.5 text-xs text-orange-300">
            {p.full_name}
            <button onClick={() => onChange(value.filter((x) => x !== p.id))} aria-label={`Remove ${p.full_name}`}><X size={11} /></button>
          </span>
        ))}
      </div>
      {rest.length > 0 && (
        <select value="" onChange={(e) => e.target.value && onChange([...value, e.target.value])}
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-gray-300 focus:border-orange-500 focus:outline-none">
          <option value="">+ Add a person</option>
          {rest.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select>
      )}
    </div>
  )
}

// ===========================================================================
// Settings
// ===========================================================================
function SettingsTab({ wf, onChanged }: { wf: Workflow; onChanged: () => Promise<void> }) {
  const [s, setS] = useState<WfSettings>(wf.settings)
  const [busy, setBusy] = useState<keyof WfSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { setS(wf.settings) }, [wf.settings])
  const can = wf.can_edit

  async function flip(k: keyof WfSettings) {
    const next = { ...s, [k]: !s[k] }
    if (k === 'show_ideas' && !next.show_ideas) next.idea_votes = false
    setS(next)
    setBusy(k)
    setError(null)
    try {
      await wfApi.saveSettings(next)
      await onChanged()
    } catch (e) {
      setError((e as Error).message)
      setS(s)
    } finally {
      setBusy(null)
    }
  }

  const row = (k: keyof WfSettings, title: string, text: ReactNode, disabled = false) => (
    <div className={`flex items-start gap-4 px-5 py-4 ${disabled ? 'opacity-45' : ''}`}>
      <div className="flex-1">
        <p className="text-sm font-medium text-white">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-gray-400">{text}</p>
      </div>
      {can && <Switch on={s[k]} busy={busy === k || disabled} onClick={() => flip(k)} label={title} />}
      {!can && <span className="text-xs text-gray-500">{s[k] ? 'On' : 'Off'}</span>}
    </div>
  )

  return (
    <div className="px-4 py-8">
      <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-[#242424] bg-[#141414]">
        <div className="flex items-start gap-3 border-b border-[#222] bg-[#171717] px-5 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-500/15 text-orange-400"><Settings size={18} /></span>
          <div>
            <h2 className="font-semibold text-white">Workflow settings</h2>
            <p className="mt-0.5 text-xs text-gray-400">Defaults for every new post and every client’s review link. A post can still switch client approval on or off.</p>
          </div>
        </div>
        <div className="px-5 pt-5"><ErrorLine text={error} /></div>

        <Section icon={<ShieldCheck size={17} />} tone="bg-sky-500/15 text-sky-300" title="Client approval" sub="How new posts get signed off">
          {row('require_client', 'Require client approval on all posts by default',
            <>Every new post starts with <b className="text-gray-200">Send to the client for approval</b> switched on — switch it off on any post. When this is off, posts skip the client unless you switch it on for that post.</>)}
        </Section>

        <Section icon={<Eye size={17} />} tone="bg-violet-500/15 text-violet-300" title="Client view" sub="What clients can see and do on their review link">
          {row('show_ideas', 'Show ideas to the client', 'Adds an Ideas tab to the client’s review link, for early feedback before writing starts.')}
          {row('idea_votes', 'Ask the client to like or decline ideas',
            'Ideas on the review link get Like / Decline buttons. It only adds a badge on your board — it never stops an idea from moving on.', !s.show_ideas)}
          {row('client_suggest', 'Let the client suggest ideas',
            <>The client can send their own ideas, marked <b className="text-gray-200">Client suggestion</b> in your Ideas column.</>)}
        </Section>
      </div>
    </div>
  )
}

function Section({ icon, tone, title, sub, children }: { icon: ReactNode; tone: string; title: string; sub: string; children: ReactNode }) {
  return (
    <div className="border-t border-[#222] first:border-t-0">
      <div className="flex items-center gap-3 px-5 pb-3 pt-5">
        <span className={`grid h-9 w-9 place-items-center rounded-xl ${tone}`}>{icon}</span>
        <div>
          <p className="font-medium text-white">{title}</p>
          <p className="text-xs text-gray-500">{sub}</p>
        </div>
      </div>
      <div className="mx-5 mb-5 divide-y divide-[#222] overflow-hidden rounded-xl border border-[#242424] bg-[#161616]">{children}</div>
    </div>
  )
}