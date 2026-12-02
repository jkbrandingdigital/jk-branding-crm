import { supabase } from '../../lib/supabase'
import { authUser } from '../../lib/auth'

export type TaskStage = {
  id: string
  name: string
  color: string
  sort_order: number
  is_default: boolean
  is_done: boolean
  is_rejected: boolean
  is_active: boolean
}

export type TaskLabel = { id: string; name: string; color: string; sort_order: number; is_active: boolean }

// A kind of design job and the time it is meant to take.
// `per_unit` ones grow: a logo is 2 hours per option, brochure inner
// pages are 30 minutes per page.
export type WorkType = {
  id: string
  name: string
  minutes: number
  per_unit: boolean
  unit: string | null
  note: string | null
  sort_order: number
  is_active: boolean
  // A group (e.g. Brochure) holds parts instead of its own time; a part
  // points at its group through parent_id. The coordinator picks the
  // group, the designer sets its parts on the task.
  is_group: boolean
  parent_id: string | null
  // Time a client's change round adds, and time one mockup adds. Both are
  // set per kind of work in Settings; a task keeps the figure it was given.
  change_minutes?: number | null
  mockup_minutes?: number | null
  // Off for work that never has a mockup (banners, posts, video, logo…):
  // its tasks show no "+ mockup".
  allows_mockup?: boolean | null
  // Festival greetings: no options, no change rounds, and "10 posts" is
  // one job with one timer (count in tasks.unit_qty).
  allows_options?: boolean | null
  allows_changes?: boolean | null
  one_timer?: boolean | null
  // No fixed time (Plan, Calendar): allowed = the time actually spent
  time_as_spent?: boolean | null
}

export type TaskAssignee = { user_id: string; assigned_by: string | null; assigned_at: string; is_current: boolean }

export type Task = {
  id: string
  task_no: number
  subject: string
  description: string | null
  priority: Priority
  stage_id: string | null
  label_id: string | null
  customer_name: string | null
  customer_phone: string | null
  lead_id: string | null
  start_at: string
  due_at: string | null
  completed_at: string | null
  repeat_every: 'none' | 'daily' | 'weekly' | 'monthly'
  branch_id: string | null
  created_by: string
  created_at: string
  updated_at: string
  work_type_id: string | null
  // How many pieces: 5 banners. Not how many options — that is its own
  // count below. One column meaning both is what made "work_qty = 5"
  // unanswerable.
  work_qty: number
  // How many design variations. Every task has Option 1 from birth, so
  // counting starts at 2.
  option_count: number
  // Set when this task is a slice of a bigger one.
  parent_task_id: string | null
  // A count inside one piece: inner pages, or posts for one-timer work.
  unit_qty?: number | null
  in_changes: boolean
  project_id: string | null
  task_assignees: TaskAssignee[]
}

// What a task was allowed and what it has actually taken
export type TimeStatus = {
  task_id: string
  work_type: string | null
  per_unit: boolean | null
  unit: string | null
  work_qty: number
  option_count: number
  parent_task_id: string | null
  // A task that has been split is a container: the work happens in its
  // children, so it carries no allowance of its own.
  child_count: number
  assigned_qty: number
  // The pieces' totals, for showing only. Never for scoring: the points
  // belong to whoever did each piece, and a figure that can be read as
  // both would sooner or later count one banner twice.
  rolled_allowed_mins: number
  rolled_spent_secs: number
  in_changes: boolean
  change_rounds: number
  client_changes: number
  our_changes: number
  allowed_mins: number | null
  actual_secs: number
  base_secs: number      // the original work
  change_secs: number    // what the client's changes took
}

// Why a job came back. Only a client's change buys more time; our own
// mistake does not, because redoing our own work is not new work.
export const CHANGE_SOURCES = [
  { key: 'client', label: 'Client asked for changes', adds: true },
  { key: 'internal', label: 'Our own mistake', adds: false },
  // The client is sitting with the designer (or on UltraViewer) and the
  // size cannot be known up front. The timer starts at once, the
  // coordinator is told, and the time actually spent is what it allows.
  { key: 'live', label: 'Live with client', adds: true },
] as const

export type Priority = 'low' | 'medium' | 'high' | 'urgent'

export const PRIORITIES: { key: Priority; label: string; cls: string }[] = [
  { key: 'low', label: 'Low', cls: 'bg-sky-950/60 text-sky-300' },
  { key: 'medium', label: 'Medium', cls: 'bg-amber-950/60 text-amber-300' },
  { key: 'high', label: 'High', cls: 'bg-orange-950/60 text-orange-300' },
  { key: 'urgent', label: 'Urgent', cls: 'bg-red-950/60 text-red-300' },
]
export const priorityOf = (k: string) => PRIORITIES.find((p) => p.key === k) ?? PRIORITIES[0]

export const REPEATS = [
  { key: 'none', label: 'Does not repeat' },
  { key: 'daily', label: 'Every day' },
  { key: 'weekly', label: 'Every week' },
  { key: 'monthly', label: 'Every month' },
] as const

const TZ = 'Asia/Kolkata'

export const fmtTaskDT = (iso: string | null) =>
  iso
    ? new Date(iso)
        .toLocaleString('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
        .replace(/\//g, '-')
        .replace(',', '')
    : '—'

export const isTaskOverdue = (t: Task, stage?: TaskStage) =>
  !!t.due_at && new Date(t.due_at).getTime() < Date.now() && !stage?.is_done && !stage?.is_rejected

export const currentAssignees = (t: Task) => t.task_assignees.filter((a) => a.is_current).map((a) => a.user_id)

export async function loadTaskStages(): Promise<TaskStage[]> {
  const { data } = await supabase.from('task_stages').select('*').eq('is_active', true).order('sort_order')
  return (data ?? []) as TaskStage[]
}

export async function loadWorkTypes(): Promise<WorkType[]> {
  const { data } = await supabase.from('work_types').select('*').eq('is_active', true).order('sort_order')
  return (data ?? []) as WorkType[]
}

// Allowed vs actual for every task, in one query — the board needs it per card
// Ids go into the URL, so long lists are asked for in slices.
const ID_SLICE = 150
const slices = (ids: string[]) => {
  const out: string[][] = []
  for (let i = 0; i < ids.length; i += ID_SLICE) out.push(ids.slice(i, i + ID_SLICE))
  return out
}

/*
  Time status for the tasks on screen only. Without ids it reads every
  task ever made — fine at 100 tasks, slow at 5,000, and the view adds up
  timers for each one.
*/
export async function loadTimeStatus(ids?: string[]): Promise<Record<string, TimeStatus>> {
  const out: Record<string, TimeStatus> = {}
  if (ids && ids.length === 0) return out
  const parts = ids
    ? await Promise.all(slices(ids).map((s) => supabase.from('task_time_status').select('*').in('task_id', s)))
    : [await supabase.from('task_time_status').select('*')]
  for (const res of parts) for (const r of (res.data ?? []) as TimeStatus[]) out[r.task_id] = r
  return out
}

// "2h", "45m", "2h 30m"
export const mins = (n: number) => {
  const m = Math.max(0, Math.round(n))
  const h = Math.floor(m / 60)
  return h > 0 ? (m % 60 ? `${h}h ${m % 60}m` : `${h}h`) : `${m}m`
}

/*
  What this task is allowed.

      work type's time  ×  pieces  ×  options

  `per_unit` is no longer part of it. The flag stays on the row because
  older screens still read it, but it decides nothing: its `unit` is
  now only a word to show ("page", "panel").
*/
export const allowedOf = (w: WorkType | undefined, qty: number, options = 1) =>
  w ? w.minutes * Math.max(qty, 1) * Math.max(options, 1) : 0

export async function loadTaskLabels(): Promise<TaskLabel[]> {
  const { data } = await supabase.from('task_labels').select('*').eq('is_active', true).order('sort_order')
  return (data ?? []) as TaskLabel[]
}

// Every task this person is allowed to see
/*
  Every open task, and closed ones (Completed / Rejected) only from the
  last `closedDays` days — closed work only grows, and nobody scrolls
  through last year's to find today's. `closedDays` null = all of them.
  A closed task counts as recent if it was completed or made in that
  window (a rejected one may have no completed_at).
*/
export async function loadTasks(closedStageIds: string[] = [], closedDays: number | null = null): Promise<Task[]> {
  const out: Task[] = []
  const since = closedDays != null && closedStageIds.length > 0
    ? new Date(Date.now() - closedDays * 86400000).toISOString()
    : null
  for (let start = 0; ; start += 1000) {
    let query = supabase
      .from('tasks')
      .select('*, task_assignees(user_id, assigned_by, assigned_at, is_current)')
      .is('deleted_at', null)
    if (since) {
      query = query.or(
        `stage_id.is.null,stage_id.not.in.(${closedStageIds.join(',')}),completed_at.gte.${since},created_at.gte.${since}`,
      )
    }
    const { data, error } = await query
      .order('created_at', { ascending: false })
      .range(start, start + 999)
    if (error) throw new Error(error.message)
    out.push(...((data ?? []) as Task[]))
    if (!data || data.length < 1000) break
  }
  return out
}

// How many comments and files each task has (one query each, not one per task)
// Only for the tasks on screen, when ids are given.
export async function loadTaskCounts(ids?: string[]): Promise<{ comments: Record<string, number>; files: Record<string, number> }> {
  const tally = (rows: { task_id: string }[]) => {
    const out: Record<string, number> = {}
    for (const r of rows) out[r.task_id] = (out[r.task_id] ?? 0) + 1
    return out
  }
  if (ids && ids.length === 0) return { comments: {}, files: {} }
  const read = async (table: 'task_comments' | 'task_attachments') => {
    const res = ids
      ? await Promise.all(slices(ids).map((s) => supabase.from(table).select('task_id').in('task_id', s)))
      : [await supabase.from(table).select('task_id')]
    return res.flatMap((r) => (r.data ?? []) as { task_id: string }[])
  }
  const [c, f] = await Promise.all([read('task_comments'), read('task_attachments')])
  return { comments: tally(c), files: tally(f) }
}

// Replace who the task is with: old people stay on record, marked as past
export async function setAssignees(taskId: string, userIds: string[], existing: TaskAssignee[]) {
  const keep = userIds
  const had = existing.map((a) => a.user_id)
  const toAdd = keep.filter((u) => !had.includes(u))
  const toRevive = keep.filter((u) => had.includes(u) && !existing.find((a) => a.user_id === u)?.is_current)
  const toRetire = existing.filter((a) => a.is_current && !keep.includes(a.user_id)).map((a) => a.user_id)
  const { data: who } = await authUser()
  const by = who.user?.id ?? null

  if (toRetire.length) {
    const { error } = await supabase
      .from('task_assignees')
      .update({ is_current: false })
      .eq('task_id', taskId)
      .in('user_id', toRetire)
    if (error) throw new Error(error.message)
  }
  if (toRevive.length) {
    const { error } = await supabase
      .from('task_assignees')
      .update({ is_current: true, assigned_by: by, assigned_at: new Date().toISOString() })
      .eq('task_id', taskId)
      .in('user_id', toRevive)
    if (error) throw new Error(error.message)
  }
  if (toAdd.length) {
    const { error } = await supabase
      .from('task_assignees')
      .insert(toAdd.map((user_id) => ({ task_id: taskId, user_id, assigned_by: by })))
    if (error) throw new Error(error.message)
  }
}