import { supabase } from './supabase'
import type { Platform } from './digital'

// ---------------------------------------------------------------------------
// Digital posts — the library, the workflow, comments and the client review
// link (Digital_DG8). Publishing to Facebook / Instagram is DG9, after Meta
// App Review; until then a post can go all the way to "Approved".
// ---------------------------------------------------------------------------

// A post's stage is the key of a workflow step (Digital_DG8c) — the five
// built-in ones below, or the Head's own ('s_…') — or 'changes'.
export type Stage = string
export type PostKind = 'post' | 'reel' | 'story' | 'carousel'
export type PostStatus = 'draft' | 'scheduled' | 'publishing' | 'published' | 'partly' | 'failed' | 'cancelled'

// Fallback looks for the built-in steps, before the workflow has loaded.
const STAGE: Record<string, { label: string; short: string; cls: string; dot: string }> = {
  idea:            { label: 'Idea',            short: 'Idea',     cls: 'bg-sky-950/60 text-sky-300',         dot: 'bg-sky-400' },
  writing:         { label: 'Writing',         short: 'Writing',  cls: 'bg-[#1f1f1f] text-gray-300',         dot: 'bg-gray-400' },
  internal_review: { label: 'Head review',     short: 'Review',   cls: 'bg-violet-950/60 text-violet-300',   dot: 'bg-violet-400' },
  client_review:   { label: 'With client',     short: 'Client',   cls: 'bg-amber-950/60 text-amber-300',     dot: 'bg-amber-400' },
  changes:         { label: 'Changes asked',   short: 'Changes',  cls: 'bg-red-950/50 text-red-300',         dot: 'bg-red-400' },
  approved:        { label: 'Approved',        short: 'Approved', cls: 'bg-green-950/60 text-green-400',     dot: 'bg-green-400' },
}

export const KIND: Record<PostKind, string> = { post: 'Post', reel: 'Reel', story: 'Story', carousel: 'Carousel' }

export type Media = { path: string; mime: string; size?: number | null; width?: number | null; height?: number | null }

export type PostRow = {
  id: string
  workspace_id: string
  workspace: string
  title: string | null
  caption: string
  kind: PostKind
  stage: Stage
  status: PostStatus
  scheduled_at: string | null
  published_at: string | null
  created_at: string
  updated_at: string
  assigned_to: string | null
  assignee: string | null
  project_id: string | null
  library_id: string | null
  thumb: { path: string; mime: string } | null
  media_count: number
  platforms: Platform[]
  comments: number
  unseen: number
  idea_vote: 'approve' | 'decline' | null
  suggested_by: string | null
}

export type Target = {
  account_id: string
  platform: Platform
  name: string
  username: string | null
  picture_url: string | null
  caption_override: string | null
  status: string
  permalink: string | null
  error: string | null
}

export type Comment = {
  id?: string
  author_kind: 'team' | 'client'
  name: string | null
  body: string
  decision: 'approve' | 'changes' | null
  created_at: string
}

export type PostDetail = Omit<PostRow, 'thumb' | 'media_count' | 'platforms' | 'comments' | 'unseen'> & {
  company_name: string
  created_by: string | null
  creator: string | null
  sent_to_client_at: string | null
  client_decided_at: string | null
  client_decided_by: string | null
  media: Media[]
  targets: Target[]
  comments: Comment[]
  rights: { edit: boolean; approve: boolean }
  needs_client: boolean
  idea_vote_by: string | null
  flow: Flow
}

// What the person looking at a post may do now (digital_post_actions).
export type Flow = {
  stage: string
  kind: StepKind
  next: { key: string; name: string; kind: StepKind } | null
  can_advance: boolean
  can_review: boolean
  can_reopen: boolean
  is_head: boolean
}

export type PostInput = {
  id: string | null
  ws: string
  title: string
  caption: string
  kind: PostKind
  plannedAt: string | null
  accounts: string[]
  media: Media[]
  overrides: Record<string, string>
  project?: string | null
  assignee?: string | null
  stage?: 'idea' | 'writing' | 'next' | null      // next = save, then send on to the next step
  needsClient?: boolean | null
}

export type ReviewTarget = { platform: Platform; name: string; username: string | null; picture_url: string | null; caption: string }
export type ReviewPost = {
  id: string
  client_state: 'open' | 'changes' | 'done'
  idea_vote: 'approve' | 'decline' | null
  suggested_by: string | null
  title: string | null
  caption: string
  kind: PostKind
  stage: Stage
  scheduled_at: string | null
  sent_at: string | null
  media: Media[]
  targets: ReviewTarget[]
  comments: Comment[]
}
export type ReviewPage = { ok: false } | {
  ok: true
  company_name: string
  settings: { show_ideas: boolean; idea_votes: boolean; can_suggest: boolean }
  posts: ReviewPost[]
  ideas: ReviewPost[]
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

export const postsApi = {
  list: (ws: string | null, from?: string | null, to?: string | null, withUndated = true) =>
    rpc<PostRow[]>('digital_posts_list', { p_ws: ws, p_from: from ?? null, p_to: to ?? null, p_with_undated: withUndated }),
  get: (id: string) => rpc<PostDetail>('digital_post', { p_id: id }),
  save: (p: PostInput) =>
    rpc<{ id: string }>('digital_post_save', {
      p_id: p.id, p_ws: p.ws, p_title: p.title, p_caption: p.caption, p_kind: p.kind,
      p_planned_at: p.plannedAt, p_accounts: p.accounts, p_media: p.media, p_overrides: p.overrides,
      p_project: p.project ?? null, p_assignee: p.assignee ?? null, p_stage: p.stage ?? null,
      p_needs_client: p.needsClient ?? null,
    }),
  stage: (id: string, stage: Stage, note?: string) => rpc('digital_post_stage', { p_id: id, p_stage: stage, p_note: note || null }),
  remove: (id: string) => rpc<{ ok: boolean; deleted: boolean }>('digital_post_remove', { p_id: id }),
  comment: (id: string, body: string) => rpc('digital_post_comment', { p_post: id, p_body: body }),
  seen: (id: string) => rpc('digital_post_seen', { p_post: id }),
  reviewLink: (ws: string, fresh = false) => rpc<{ path: string }>('digital_review_link', { p_ws: ws, p_new: fresh }),
  // The client's page — no login.
  reviewOpen: (token: string) => rpc<ReviewPage>('digital_review_open', { p_token: token }),
  reviewComment: (token: string, post: string, name: string, body: string) =>
    rpc('digital_review_comment', { p_token: token, p_post: post, p_name: name, p_body: body }),
  reviewDecide: (token: string, post: string, name: string, decision: 'approve' | 'changes', note: string) =>
    rpc('digital_review_decide', { p_token: token, p_post: post, p_name: name, p_decision: decision, p_note: note || null }),
  reviewIdeaVote: (token: string, post: string, name: string, vote: 'approve' | 'decline', note: string) =>
    rpc('digital_review_idea_vote', { p_token: token, p_post: post, p_name: name, p_vote: vote, p_note: note || null }),
  reviewSuggest: (token: string, name: string, title: string, body: string) =>
    rpc('digital_review_suggest', { p_token: token, p_name: name, p_title: title, p_body: body }),
  setClient: (id: string, on: boolean) => rpc('digital_post_set_client', { p_id: id, p_on: on }),
}

// ---------------------------------------------------------------------------
// Media. The bucket is public-read (DG8) with random file names, so a plain
// URL works for the team, the client page, and later for Meta.
// ---------------------------------------------------------------------------
export const BUCKET = 'digital-media'
export const MAX_IMAGE = 8 * 1024 * 1024        // Instagram's limit for a picture
export const MAX_VIDEO = 100 * 1024 * 1024      // the bucket limit

export function mediaUrl(path: string) {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

export const isVideo = (m: { mime: string }) => m.mime.startsWith('video/')

function measure(file: File): Promise<{ width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const done = (w: number | null, h: number | null) => { URL.revokeObjectURL(url); resolve({ width: w, height: h }) }
    if (file.type.startsWith('video/')) {
      const v = document.createElement('video')
      v.preload = 'metadata'
      v.onloadedmetadata = () => done(v.videoWidth || null, v.videoHeight || null)
      v.onerror = () => done(null, null)
      v.src = url
    } else {
      const img = new Image()
      img.onload = () => done(img.naturalWidth || null, img.naturalHeight || null)
      img.onerror = () => done(null, null)
      img.src = url
    }
  })
}

// Path: <workspace>/<batch>/<random>.<ext>. Only the first part is checked by
// the storage policy (and by digital_post_save), so one batch per composer
// is enough — no post id is needed before the first save.
export async function uploadMedia(ws: string, batch: string, file: File): Promise<Media> {
  const isVid = file.type.startsWith('video/')
  if (!isVid && !file.type.startsWith('image/')) throw new Error(`${file.name}: only pictures and videos.`)
  if (!isVid && file.size > MAX_IMAGE) throw new Error(`${file.name} is over 8 MB. Instagram will not take it.`)
  if (isVid && file.size > MAX_VIDEO) throw new Error(`${file.name} is over 100 MB.`)
  const ext = (file.name.split('.').pop() || (isVid ? 'mp4' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '')
  const path = `${ws}/${batch}/${crypto.randomUUID()}.${ext}`
  const [{ width, height }, up] = await Promise.all([
    measure(file),
    supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false }),
  ])
  if (up.error) throw new Error(up.error.message)
  return { path, mime: file.type, size: file.size, width, height }
}

// ---------------------------------------------------------------------------
// Dates (IST, like the rest of the CRM)
// ---------------------------------------------------------------------------
const IST = 'Asia/Kolkata'
export const fmtWhen = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { timeZone: IST, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'No date'
export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit' })
// yyyy-mm-dd of the IST day
export const istDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: IST })

export function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`
  return new Date(iso).toLocaleDateString('en-IN', { timeZone: IST, day: 'numeric', month: 'short' })
}

export function reviewMessage(contact: string | null | undefined, url: string) {
  return [
    `Hello${contact ? ` ${contact}` : ''},`,
    '',
    'Your posts from JK Branding are ready to check. Open this link, have a look, and press Approve or tell us what to change:',
    url,
    '',
    'No login needed. Keep this link — new posts will show up on the same page.',
  ].join('\n')
}

// Where a post sits in the calendar's lists.
export function bucketOf(p: Pick<PostRow, 'status' | 'stage' | 'scheduled_at'>): 'queue' | 'drafts' | 'history' {
  if (['published', 'partly', 'failed'].includes(p.status)) return 'history'
  if (p.status === 'scheduled' || p.status === 'publishing') return 'queue'
  if (stageInfo(p.stage).kind === 'final' && p.scheduled_at) return 'queue'
  return 'drafts'
}

// ---------------------------------------------------------------------------
// Content libraries (Digital_DG8b) — folders of posts for one client, each
// with a type and time slots. Sending on the slots is DG9 (after Meta).
// ---------------------------------------------------------------------------
export type LibraryKind = 'evergreen' | 'campaign' | 'seasonal' | 'festival' | 'custom'
export type Slot = { dow: number; at: string }          // dow 1 = Monday … 7 = Sunday, at "HH:MM"

export type Library = {
  id: string
  name: string
  kind: LibraryKind
  season_from: string | null      // yyyy-mm-dd, only month and day matter
  season_to: string | null
  account_ids: string[]
  is_paused: boolean
  created_at: string
  slots: Slot[]
  counts: { posts: number; drafts: number; approval: number }
}

export const LIB_KIND: Record<LibraryKind, { label: string; sub: string; tag: string; tone: string }> = {
  evergreen: { label: 'Evergreen feed', tag: 'Recurring', tone: 'bg-emerald-500/15 text-emerald-300',
    sub: 'Tips, quotes, product reminders — posts that come round again on the time slots and never expire.' },
  campaign:  { label: 'Campaign burst', tag: 'One-time', tone: 'bg-amber-500/15 text-amber-300',
    sub: 'A launch, an offer or an event series. Each post goes out once, then retires.' },
  seasonal:  { label: 'Seasonal promo', tag: 'Every year', tone: 'bg-violet-500/15 text-violet-300',
    sub: 'Only between two dates each year — wedding season, monsoon sale, back to school.' },
  festival:  { label: 'Festival greetings', tag: 'Festivals', tone: 'bg-orange-500/15 text-orange-300',
    sub: 'Diwali, Navratri, Uttarayan, Holi, Independence Day … ready before the day comes.' },
  custom:    { label: 'Custom library', tag: 'Your way', tone: 'bg-sky-500/15 text-sky-300',
    sub: 'Pick the name and use it however you like.' },
}

export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "Mon, Wed 11:00 · Fri 18:30"
export function slotsText(slots: Slot[]) {
  if (slots.length === 0) return 'No time slots'
  const byTime = new Map<string, number[]>()
  for (const s of slots) byTime.set(s.at, [...(byTime.get(s.at) ?? []), s.dow])
  return Array.from(byTime.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([at, days]) => `${days.length === 7 ? 'Every day' : days.sort().map((d) => DOW[d - 1]).join(', ')} ${at}`)
    .join(' · ')
}

export const seasonText = (from: string | null, to: string | null) => {
  const f = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`
  return from && to ? `${f(from)} – ${f(to)}` : ''
}

export const libApi = {
  list: (ws: string) => rpc<Library[]>('digital_libraries', { p_ws: ws }),
  save: (l: { id: string | null; ws: string; name: string; kind: LibraryKind; from: string | null; to: string | null; accounts: string[]; paused?: boolean }) =>
    rpc<{ id: string }>('digital_library_save', {
      p_id: l.id, p_ws: l.ws, p_name: l.name, p_kind: l.kind, p_from: l.from, p_to: l.to, p_accounts: l.accounts, p_paused: !!l.paused,
    }),
  remove: (id: string) => rpc('digital_library_delete', { p_id: id }),
  setSlots: (id: string, slots: Slot[]) => rpc('digital_library_slots_set', { p_lib: id, p_slots: slots }),
  setPostLibrary: (post: string, lib: string | null) => rpc('digital_post_set_library', { p_post: post, p_lib: lib }),
  bulkAdd: (lib: string, media: Media[], caption: string) =>
    rpc<{ added: number }>('digital_library_bulk_add', { p_lib: lib, p_media: media, p_caption: caption }),
}

// ---------------------------------------------------------------------------
// Workflow (Digital_DG8c) — the steps a post goes through, set up by the
// Digital Head for every client. DigitalHome loads it once and calls
// registerWorkflow(); stageInfo() and flowSteps() then follow it
// everywhere (cards, calendar, kanban, library).
// ---------------------------------------------------------------------------
export type StepKind = 'idea' | 'work' | 'review' | 'client' | 'final'
export type StepColor = 'blue' | 'orange' | 'cyan' | 'green' | 'purple' | 'red' | 'amber' | 'pink' | 'gray'
export type OnMiss = 'none' | 'escalate' | 'hold'

export type WfStep = {
  key: string
  name: string
  kind: StepKind
  color: StepColor
  position: number
  enabled: boolean
  builtin: boolean
  assignees: { id: string; full_name: string }[]
  timeout_hours: number | null
  lead_days: number | null
  on_miss: OnMiss
  posts: number
}
export type WfSettings = { require_client: boolean; show_ideas: boolean; idea_votes: boolean; client_suggest: boolean }
export type Workflow = { stages: WfStep[]; settings: WfSettings; can_edit: boolean }

// Full class names (Tailwind only keeps classes it can see written out).
export const STEP_COLOR: Record<StepColor, { dot: string; chip: string; soft: string; icon: string; swatch: string }> = {
  blue:   { dot: 'bg-sky-400',     chip: 'bg-sky-950/60 text-sky-300',         soft: 'from-sky-500/10',     icon: 'bg-sky-500/15 text-sky-300',         swatch: 'bg-sky-500' },
  orange: { dot: 'bg-orange-400',  chip: 'bg-orange-950/60 text-orange-300',   soft: 'from-orange-500/10',  icon: 'bg-orange-500/15 text-orange-300',   swatch: 'bg-orange-500' },
  cyan:   { dot: 'bg-cyan-400',    chip: 'bg-cyan-950/60 text-cyan-300',       soft: 'from-cyan-500/10',    icon: 'bg-cyan-500/15 text-cyan-300',       swatch: 'bg-cyan-500' },
  green:  { dot: 'bg-green-400',   chip: 'bg-green-950/60 text-green-400',     soft: 'from-green-500/10',   icon: 'bg-green-500/15 text-green-300',     swatch: 'bg-green-500' },
  purple: { dot: 'bg-violet-400',  chip: 'bg-violet-950/60 text-violet-300',   soft: 'from-violet-500/10',  icon: 'bg-violet-500/15 text-violet-300',   swatch: 'bg-violet-500' },
  red:    { dot: 'bg-red-400',     chip: 'bg-red-950/50 text-red-300',         soft: 'from-red-500/10',     icon: 'bg-red-500/15 text-red-300',         swatch: 'bg-red-500' },
  amber:  { dot: 'bg-amber-400',   chip: 'bg-amber-950/60 text-amber-300',     soft: 'from-amber-500/10',   icon: 'bg-amber-500/15 text-amber-300',     swatch: 'bg-amber-500' },
  pink:   { dot: 'bg-pink-400',    chip: 'bg-pink-950/60 text-pink-300',       soft: 'from-pink-500/10',    icon: 'bg-pink-500/15 text-pink-300',       swatch: 'bg-pink-500' },
  gray:   { dot: 'bg-gray-400',    chip: 'bg-[#1f1f1f] text-gray-300',         soft: 'from-gray-500/10',    icon: 'bg-gray-500/15 text-gray-300',       swatch: 'bg-gray-500' },
}

const DEFAULT_STEPS: WfStep[] = [
  { key: 'idea', name: 'Ideas', kind: 'idea', color: 'purple' },
  { key: 'writing', name: 'Writing', kind: 'work', color: 'blue' },
  { key: 'internal_review', name: 'Manager review', kind: 'review', color: 'orange' },
  { key: 'client_review', name: 'Client review', kind: 'client', color: 'cyan' },
  { key: 'approved', name: 'Approved', kind: 'final', color: 'green' },
].map((x, i) => ({ ...x, kind: x.kind as StepKind, color: x.color as StepColor, position: (i + 1) * 10, enabled: true, builtin: true,
  assignees: [], timeout_hours: null, lead_days: null, on_miss: 'none' as OnMiss, posts: 0 }))

let REG: Workflow = { stages: DEFAULT_STEPS, settings: { require_client: true, show_ideas: false, idea_votes: false, client_suggest: false }, can_edit: false }
export function registerWorkflow(wf: Workflow) { REG = wf }
export const getWorkflow = () => REG

// Switched-on steps in order.
export const flowSteps = () => REG.stages.filter((s) => s.enabled).sort((a, b) => a.position - b.position)
export const ideasOn = () => REG.stages.some((s) => s.key === 'idea' && s.enabled)
export const clientStepOn = () => REG.stages.some((s) => s.kind === 'client' && s.enabled)

export function stageInfo(key: string): { label: string; short: string; cls: string; dot: string; kind: StepKind; color: StepColor } {
  if (key === 'changes') return { label: 'Changes asked', short: 'Changes', cls: STEP_COLOR.red.chip, dot: STEP_COLOR.red.dot, kind: 'work', color: 'red' }
  const s = REG.stages.find((x) => x.key === key)
  if (s) return { label: s.name, short: s.name, cls: STEP_COLOR[s.color].chip, dot: STEP_COLOR[s.color].dot, kind: s.kind, color: s.color }
  const f = STAGE[key]
  return f
    ? { ...f, kind: key === 'idea' ? 'idea' : key === 'approved' ? 'final' : key === 'client_review' ? 'client' : key === 'internal_review' ? 'review' : 'work', color: 'gray' }
    : { label: key, short: key, cls: STEP_COLOR.gray.chip, dot: STEP_COLOR.gray.dot, kind: 'work', color: 'gray' }
}

// Where "Send on" from Writing goes for a post (the client step is skipped
// when the post does not need the client).
export function nextAfterWriting(needsClient: boolean) {
  const w = REG.stages.find((s) => s.key === 'writing')
  return flowSteps().find((s) => s.kind !== 'idea' && s.position > (w?.position ?? 20) && (s.kind !== 'client' || needsClient)) ?? null
}

export const wfApi = {
  get: () => rpc<Workflow>('digital_workflow'),
  saveStep: (x: { key: string | null; after: string | null; name: string; kind: StepKind; color: StepColor; assignees: string[];
    timeout: number | null; lead: number | null; onMiss: OnMiss }) =>
    rpc<{ key: string }>('digital_wf_stage_save', {
      p_key: x.key, p_after: x.after, p_name: x.name, p_kind: x.kind, p_color: x.color, p_assignees: x.assignees,
      p_timeout: x.timeout, p_lead: x.lead, p_on_miss: x.onMiss,
    }),
  toggle: (key: string, on: boolean) => rpc('digital_wf_stage_toggle', { p_key: key, p_on: on }),
  removeStep: (key: string) => rpc('digital_wf_stage_delete', { p_key: key }),
  saveSettings: (x: WfSettings) => rpc('digital_wf_settings_save', {
    p_require: x.require_client, p_show_ideas: x.show_ideas, p_idea_votes: x.idea_votes, p_suggest: x.client_suggest,
  }),
}