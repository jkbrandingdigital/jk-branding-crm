import { supabase } from '../../lib/supabase'

/*
  The daily work log, in the same columns the team kept by hand in the
  sheet:

    Designer | Coordinator | Date | Start Time | TaskNo | Company |
    Service | Updates | End Time | ProjectStatus

  One row per TASK per designer per day, as in the sheet: two banners in
  one task are one row. Start Time = the first Start that day, End Time =
  the last Pause/Stop that day; the sittings in between are folded in.
  TaskNo is the day's count for that designer (1, 2, 3 …), not the CRM
  number, exactly as in the sheet.

  Updates comes from History: if the task was moved to In Feedback or
  Completed after this sitting (before the next one), it says SENT or
  FINAL FILE SENT; otherwise ONGOING. ProjectStatus is the task's stage
  today.
*/

type Session = {
  id: string
  task_id: string
  user_id: string
  started_at: string
  ended_at: string | null
  part_kind: string | null
  part_no: number | null
}
type TaskRow = {
  id: string
  task_no: number | null
  subject: string | null
  customer_name: string | null
  created_by: string | null
  stage_id: string | null
  work_qty: number | null
  parent_task_id: string | null
  work_types: { name: string | null } | { name: string | null }[] | null
}
type Activity = { task_id: string; created_at: string; detail: string | null }

const TZ = 'Asia/Kolkata'
const SLICE = 150
const slices = <T,>(xs: T[]) => {
  const out: T[][] = []
  for (let i = 0; i < xs.length; i += SLICE) out.push(xs.slice(i, i + SLICE))
  return out
}

// "20-Nov-2026"
const dateOf = (iso: string) => {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' })
    .formatToParts(new Date(iso))
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? ''
  return `${g('day')}-${g('month')}-${g('year')}`
}
// "2:24:47 PM"
const timeOf = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })
    : ''
const dayKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ })

const cell = (v: unknown) => {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// "ALPHA MARKETING - BROCHURE DESIGN · Inner Pages" → "ALPHA MARKETING"
const companyOf = (t: TaskRow | undefined, parent: TaskRow | undefined) => {
  const own = (parent?.customer_name || t?.customer_name || '').trim()
  if (own) return own.toUpperCase()
  const subj = (parent?.subject || t?.subject || '').split('·')[0]
  return subj.split(' - ')[0].trim().toUpperCase()
}

const updateOf = (toStage: string | null, running: boolean) => {
  if (!toStage) return running ? 'ONGOING' : 'ONGOING'
  const s = toStage.toLowerCase()
  if (s.includes('feedback')) return 'SENT'
  if (s.includes('complete')) return 'FINAL FILE SENT'
  if (s.includes('reject')) return 'REJECTED'
  return 'ONGOING'
}

async function readAll<T>(build: (from: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const out: T[] = []
  for (let start = 0; ; start += 1000) {
    const { data, error } = await build(start)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < 1000) break
  }
  return out
}

/**
 * Builds and downloads the work log for the days from..to (IST, both
 * included). userId = one designer; empty = everyone this person may see.
 * Returns the number of rows written.
 */
export async function downloadWorkLog(from: string, to: string, userId: string | null): Promise<number> {
  const startIso = new Date(`${from}T00:00:00+05:30`).toISOString()
  const endIso = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86400000).toISOString()

  // 1. Sittings in the days asked for
  const sessions = await readAll<Session>((s) => {
    let q = supabase
      .from('task_sessions')
      .select('id, task_id, user_id, started_at, ended_at, part_kind, part_no')
      .gte('started_at', startIso)
      .lt('started_at', endIso)
    if (userId) q = q.eq('user_id', userId)
    return q.order('started_at').range(s, s + 999)
  })
  // Under a minute is a mis-click, not work.
  const real = sessions.filter(
    (s) => !s.ended_at || new Date(s.ended_at).getTime() - new Date(s.started_at).getTime() >= 60000,
  )
  if (real.length === 0) return 0

  // 2. Their tasks, the group jobs above parts, stages, names
  const taskIds = [...new Set(real.map((s) => s.task_id))]
  const tasks: TaskRow[] = []
  for (const ids of slices(taskIds)) {
    const { data } = await supabase
      .from('tasks')
      .select('id, task_no, subject, customer_name, created_by, stage_id, work_qty, parent_task_id, work_types(name)')
      .in('id', ids)
    tasks.push(...((data ?? []) as unknown as TaskRow[]))
  }
  const parentIds = [...new Set(tasks.map((t) => t.parent_task_id).filter((x): x is string => !!x))]
    .filter((id) => !tasks.some((t) => t.id === id))
  for (const ids of slices(parentIds)) {
    const { data } = await supabase
      .from('tasks')
      .select('id, task_no, subject, customer_name, created_by, stage_id, work_qty, parent_task_id, work_types(name)')
      .in('id', ids)
    tasks.push(...((data ?? []) as unknown as TaskRow[]))
  }
  const taskOf = new Map(tasks.map((t) => [t.id, t]))

  const peopleIds = [...new Set([
    ...real.map((s) => s.user_id),
    ...tasks.map((t) => t.created_by).filter((x): x is string => !!x),
  ])]
  const nameOf = new Map<string, string>()
  // staff_directory first — it reads every name whatever the profiles
  // rules let this person see (the coordinator column came out empty).
  {
    const { data } = await supabase.rpc('staff_directory')
    for (const p of (data ?? []) as { id?: string; user_id?: string; full_name?: string | null; name?: string | null }[]) {
      const id = p.id ?? p.user_id
      const nm = p.full_name ?? p.name ?? ''
      if (id && nm) nameOf.set(id, nm)
    }
  }
  for (const ids of slices(peopleIds.filter((id) => !nameOf.has(id)))) {
    const { data } = await supabase.from('profiles').select('id, full_name').in('id', ids)
    for (const p of (data ?? []) as { id: string; full_name: string | null }[]) if (p.full_name) nameOf.set(p.id, p.full_name)
  }

  const { data: st } = await supabase.from('task_stages').select('id, name')
  const stageName = new Map(((st ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]))

  // 3. Stage moves (History), to say what happened after each sitting
  const acts: Activity[] = []
  for (const ids of slices(taskIds)) {
    const { data } = await supabase
      .from('task_activities')
      .select('task_id, created_at, detail')
      .eq('kind', 'stage')
      .in('task_id', ids)
      .gte('created_at', startIso)
      .order('created_at')
    acts.push(...((data ?? []) as Activity[]))
  }
  // All sittings per task (any designer) — the next one closes the window.
  const byTask = new Map<string, Session[]>()
  for (const s of real) byTask.set(s.task_id, [...(byTask.get(s.task_id) ?? []), s])

  // 4. One row per designer · day · task
  type Group = { user: string; day: string; task: string; first: Session; list: Session[] }
  const groups = new Map<string, Group>()
  for (const s of real) {
    const key = `${s.user_id}|${dayKey(s.started_at)}|${s.task_id}`
    const g = groups.get(key)
    if (g) g.list.push(s)
    else groups.set(key, { user: s.user_id, day: dayKey(s.started_at), task: s.task_id, first: s, list: [s] })
  }
  const ordered = [...groups.values()].sort((a, b) => {
    const na = (nameOf.get(a.user) ?? '').localeCompare(nameOf.get(b.user) ?? '')
    if (na !== 0) return na
    return a.first.started_at.localeCompare(b.first.started_at)
  })

  const serial = new Map<string, number>()
  const rows: unknown[][] = []
  const firstName = (id: string | null | undefined) => (id ? (nameOf.get(id) ?? '').trim().split(/\s+/)[0] ?? '' : '')

  for (const g of ordered) {
    const t = taskOf.get(g.task)
    const parent = t?.parent_task_id ? taskOf.get(t.parent_task_id) : undefined
    const wt = Array.isArray(t?.work_types) ? t?.work_types[0] : t?.work_types

    const k = `${g.user}|${g.day}`
    const n = (serial.get(k) ?? 0) + 1
    serial.set(k, n)

    const start = g.list[0].started_at
    const running = g.list.some((x) => !x.ended_at)
    const end = running ? null : g.list.reduce((m, x) => (x.ended_at! > m ? x.ended_at! : m), g.list[0].ended_at!)

    // Service: the work, how many, and what kind of work that day
    let service = (wt?.name ?? (t?.subject ?? '').split(' - ').slice(1).join(' - ') ?? '').toUpperCase()
    if ((t?.work_qty ?? 1) > 1) service += ` - ${t?.work_qty}`
    const kinds = new Set(g.list.map((x) => x.part_kind))
    if (kinds.has('change')) service += ' - CHANGES'
    if (kinds.has('mockup')) service += ' - MOCKUP'

    // Updates: the last stage move from the first Start that day until
    // this task's next sitting on another day (or now)
    const later = (byTask.get(g.task) ?? []).find((x) => x.started_at > start && dayKey(x.started_at) !== g.day)
    const winEnd = later?.started_at ?? '9999'
    const moves = acts.filter((a) => a.task_id === g.task && a.created_at >= start && a.created_at < winEnd)
    const last = moves[moves.length - 1]
    const toStage = last?.detail?.split(' → ')[1] ?? null
    const updates = updateOf(toStage, running)

    const coordinatorId = parent?.created_by ?? t?.created_by ?? null
    rows.push([
      firstName(g.user).toUpperCase(),
      firstName(coordinatorId).charAt(0).toUpperCase(),
      dateOf(start),
      timeOf(start),
      n,
      companyOf(t, parent),
      service,
      updates,
      timeOf(end),
      (t?.stage_id ? stageName.get(t.stage_id) : '') ?? '',
    ])
  }

  const head = ['Designer', 'Coordinator', 'Date', 'Start Time', 'TaskNo', 'Company', 'Service', 'Updates', 'End Time', 'ProjectStatus']
  const csv = [head, ...rows].map((r) => r.map(cell).join(',')).join('\n')
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `work-log-${from}-to-${to}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  return rows.length
}