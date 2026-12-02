import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Plus, Search, X, Lock, CheckCircle2, AlertCircle, KeyRound, Wand2, UserCheck, UserX, Home, Building2, ShieldCheck, Printer, Truck, Clock3, Megaphone } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { DateField } from './DateField'
import { authUser } from '../lib/auth'

type Profile = {
  id: string
  emp_code: string
  full_name: string
  phone: string | null
  branch_id: string | null
  department_id: string | null
  designation: string | null
  date_of_joining: string | null
  work_mode: string | null
  is_active: boolean
}
type AuthInfo = { id: string; email?: string; last_sign_in_at?: string }
type Option = { id: string; name: string }
type Perms = Record<string, boolean>
type Module = { key: string; label: string }
type Form = {
  full_name: string
  email: string
  password: string
  phone: string
  role: string
  branch_id: string
  department_id: string
  designation: string
  date_of_joining: string
  work_mode: string
}

const ROLE_LABEL: Record<string, string> = {
  super_admin: 'Super Admin',
  hr: 'HR',
  branch_manager: 'Branch Manager',
  sales: 'Sales',
  design_team: 'Design Team',
  dispatch: 'Dispatch',
  accounts: 'Accounts',
  reception: 'Reception',
  digital: 'Digital',
}
// The order the count tiles appear in; any role in ROLE_LABEL left out of
// this list still gets a tile, at the end.
const ROLE_TILE_ORDER = ['reception','sales', 'design_team', 'digital', 'dispatch', 'accounts', 'branch_manager', 'hr', 'super_admin']
const ROLE_TILES = [
  ...ROLE_TILE_ORDER.filter((r) => r in ROLE_LABEL),
  ...Object.keys(ROLE_LABEL).filter((r) => !ROLE_TILE_ORDER.includes(r)),
]

const ROLE_CHIP: Record<string, string> = {
  super_admin: 'bg-purple-950/60 text-purple-300',
  hr: 'bg-blue-950/60 text-blue-300',
  branch_manager: 'bg-orange-950/60 text-orange-300',
  sales: 'bg-[#1f1f1f] text-gray-300',
  design_team: 'bg-teal-950/60 text-teal-300',
  dispatch: 'bg-sky-950/60 text-sky-300',
  accounts: 'bg-emerald-950/60 text-emerald-300',
  reception: 'bg-amber-950/60 text-amber-300',
  digital: 'bg-fuchsia-950/60 text-fuchsia-300',
}
// Which modules are offered for each role
const ROLE_MODULES: Record<string, string[]> = {
  super_admin: ['mod_leads', 'mod_reminders', 'mod_reports', 'mod_evolution', 'mod_performance', 'mod_targets', 'mod_employees', 'mod_tasks', 'mod_notes', 'mod_quotations', 'mod_invoices', 'mod_print_jobs', 'mod_customers', 'mod_projects',
                'mod_job_works', 'job_work_create', 'job_work_edit', 'job_work_view_all', 'job_work_payment', 'mod_dispatch', 'dispatch_qc', 'dispatch_courier',
                'attendance_view_all', 'attendance_view_branch', 'attendance_edit', 'scan_setup', 'leave_approve', 'mod_payroll', 'payroll_view_all', 'payroll_approve', 'mod_assets', 'asset_edit', 'mod_policies', 'policy_edit'],
  hr: ['mod_employees', 'mod_leads', 'mod_reminders', 'mod_tasks', 'mod_notes',
       'attendance_view_all', 'attendance_view_branch', 'attendance_edit', 'scan_setup', 'leave_approve', 'mod_payroll', 'payroll_view_all', 'payroll_approve', 'mod_assets', 'asset_edit', 'mod_policies', 'policy_edit'],
  branch_manager: ['attendance_view_branch', 'mod_leads', 'mod_reminders', 'mod_reports', 'mod_evolution', 'mod_performance', 'mod_targets', 'mod_employees', 'mod_tasks', 'mod_notes', 'mod_quotations', 'mod_print_jobs', 'mod_customers', 'mod_projects',
                   'mod_job_works', 'job_work_create', 'job_work_edit', 'job_work_view_branch', 'job_work_payment'],
  sales: ['mod_leads', 'mod_reminders', 'mod_reports', 'mod_evolution', 'mod_performance', 'mod_tasks', 'mod_notes', 'mod_quotations', 'mod_customers', 'mod_projects',
          // Sales opens the job work — they are the ones who know what
          // the client bought and what it has to cost.
          'mod_job_works', 'job_work_create'],
  // Printing Media is not in this list for a designer. It gets a box of
  // its own below, because picking who handles printing is a decision
  // about a person's job, not one more thing they are allowed to open.
  // `mod_project_board`, not `mod_projects`: the board is one person's
  // job on this team, not the whole team's. Switch it on for the project
  // co-ordinator and the Projects line appears for them alone.
  // `project_coordinate` is the other half of that job — moving cards
  // between stages and taking an unclaimed one on.
  //
  // It is a toggle rather than something worked out from a job title,
  // because a title is typed by hand: one spelling slip and the right
  // silently never arrives, with nothing on screen to say why.
  // Job Work is offered here, but it is not a default for anybody —
  // Printing Media is not either. The register is one person's job on
  // this team, not the whole team's, so it arrives by a switch and not
  // by having the role.
  design_team: ['mod_tasks', 'mod_reminders', 'mod_notes', 'mod_project_board', 'project_coordinate',
                'mod_job_works', 'job_work_create'],

  // The two people who check what comes back from the printer. Their
  // register is their whole job, so it is on by default — there is no
  // version of this role that does not open it.
  dispatch: ['mod_job_works', 'mod_dispatch', 'dispatch_qc', 'dispatch_courier', 'job_work_payment'],

  // Accounts watches the same register for what is still owed. No check,
  // no courier — paying for a job and passing it are two different jobs,
  // and one person doing both is how a bad lot gets paid for.
    accounts: ['mod_job_works', 'job_work_view_all', 'job_work_payment', 'mod_customers', 'mod_projects'],

  // The Digital team. Their Digital switches are in the Digital box above
  // the grid; these are the everyday tools beside them.
  digital: ['mod_tasks', 'mod_todos', 'mod_reminders', 'mod_notes', 'mod_project_board'],
}

// Everything the admin area holds, grouped the way its sidebar groups it.
// This is the list a sub admin is given — tick a department and they see
// that department, nothing else.
const ADMIN_GROUPS: { title: string; keys: string[]; note?: string }[] = [
  { title: 'Sales Department', keys: ['mod_leads', 'mod_lead_assignment', 'mod_performance', 'mod_reports', 'mod_evolution', 'mod_questions', 'mod_targets'] },
  // Attendance, leave, payroll, assets and policies all landed in
  // app_modules as they were built, and none of them were ever added
  // here — so eleven rights existed that could only be switched on with
  // SQL. A key in the database that no screen offers is a key nobody
  // has.
  {
    title: 'HR Department',
    keys: [
      'mod_employees', 'attendance_view_all', 'attendance_view_branch', 'attendance_edit', 'scan_setup',
      'leave_approve', 'mod_assets', 'asset_edit', 'mod_policies', 'policy_edit',
    ],
  },
  {
    title: 'Payroll',
    keys: ['mod_payroll', 'payroll_view_all', 'payroll_approve'],
    note: 'Approve payroll should go to somebody who does NOT prepare it. '
        + 'Whoever builds a month cannot approve it — give both to one person '
        + 'and the checking step is just an extra click.',
  },
  { title: 'Productivity', keys: ['mod_tasks', 'mod_reminders', 'mod_notes'] },
  // Projects sit with the customer and the quotation they came from,
  // which is where the sidebar puts them too.
  { title: 'Business', keys: ['mod_quotations', 'mod_customers', 'mod_projects', 'mod_project_board', 'project_coordinate', 'project_view_money'] },
  { title: 'Designing Department', keys: ['timer_view_all', 'design_perf', 'work_types_edit', 'mod_print_jobs', 'extra_time_approve'] },
  // Job work and dispatch are one department on the sidebar and one here.
  // Vendor payment sits with them rather than under Finance, because the
  // figure it settles is on the job work.
  {
    title: 'Production & Dispatch',
    keys: [
      'mod_job_works', 'job_work_create', 'job_work_edit', 'job_work_delete',
      'job_work_view_all', 'job_work_view_branch', 'job_work_payment',
      'mod_dispatch', 'dispatch_qc', 'dispatch_courier',
    ],
    note: 'Whoever passes the quality check should not also settle the vendor. '
        + 'Give one person both and the lot that was sent back is paid for anyway.',
  },
  // Written out, not DIGITAL_KEYS: that list is declared further down, and
  // reading it here would run before it exists.
  {
    title: 'Digital Department',
    keys: ['mod_digital', 'digital_view_all', 'digital_workspace_manage', 'digital_connect',
           'digital_post_create', 'digital_post_edit', 'digital_publish'],
  },
  { title: 'Company', keys: ['mod_settings', 'mod_backup'] },
]

// What a person may do inside the lead module
const ACTION_LABEL: Record<string, string> = {
  lead_view_all: 'See every lead',
  lead_create: 'Add leads',
  lead_edit: 'Edit leads',
  lead_assign: 'Assign / transfer leads',
  lead_delete: 'Delete leads',
  lead_export: 'Export leads',
  lead_settings: 'Lead settings (assignment, labels)',
}

// What a person may do inside the task module
const TASK_ACTION_LABEL: Record<string, string> = {
  task_view_all: 'See every task',
  task_create: 'Add tasks',
  task_edit: 'Edit tasks',
  task_assign: 'Assign tasks to others',
  task_close: 'Complete or reject tasks',
  task_delete: 'Delete tasks',
  task_settings: 'Task settings (stages, labels)',
}

// What a person may do inside the quotation module
const QUOTE_ACTION_LABEL: Record<string, string> = {
  quote_create: 'Create quotations',
  quote_edit: 'Edit quotations',
  quote_view_all: 'See every quotation',
  quote_delete: 'Delete quotations',
  quote_settings: 'Quotation settings (company, products)',
}

// What a person may do inside the customer module
const CUSTOMER_ACTION_LABEL: Record<string, string> = {
  customer_view_all: 'See every customer',
  customer_edit: "Edit anyone's customer",
  customer_delete: 'Delete customers',
}

// What a person may do inside the project module
const PROJECT_ACTION_LABEL: Record<string, string> = {
  project_view_all: 'See every project',
  project_edit: "Edit anyone's project",
  project_delete: 'Delete projects',
}

// What a person may do inside Printing Media.
//
// The module switch alone already lets them keep the register — add
// entries, mark the mail sent, correct their own lines. These three are
// the ones a Super Admin hands out on top of that.
const PRINT_ACTION_LABEL: Record<string, string> = {
  print_lists_edit: 'Edit services & offsets',
  print_job_edit: "Edit anyone's entry",
  print_job_delete: 'Delete entries',
}

// What a person may do inside Job Work.
//
// The module switch alone lets them watch the register and add
// production updates. These are the ones handed out on top.
const JOB_WORK_ACTION_LABEL: Record<string, string> = {
  job_work_create: 'Open a job work',
  job_work_edit: "Change anyone's job work",
  job_work_view_all: "See everyone's job work",
  job_work_delete: 'Delete job work',
  job_work_payment: 'Vendor payment',
}

// The two things dispatch does that nobody else may.
//
// They are separate because they are separate jobs. Somebody can be
// trusted to open boxes and say what they found without also being the
// one who books the lorry.
const DISPATCH_ACTION_LABEL: Record<string, string> = {
  dispatch_qc: 'Pass or reject a lot',
  dispatch_courier: 'Add courier & LR number',
}

// Digital — social media for clients. A switch, not a role: the Digital
// team sits in whatever role fits them, and the box below appears for
// anybody in the Digital department. These are handed out on top of
// "Digital" itself.
const DIGITAL_ACTION_LABEL: Record<string, string> = {
  digital_view_all: 'See every client workspace',
  digital_workspace_manage: 'Make workspaces & pick the team',
  digital_connect: 'Connect pages & send client links',
  digital_post_create: 'Write posts',
  digital_post_edit: "Change anyone's post",
  digital_publish: 'Schedule & publish',
}
// Offered to the Digital department. The department is picked from a list,
// not typed, so matching its name is safe in a way a job title is not.
const isDigitalDept = (name: string | undefined) => /digital/i.test(name ?? '')

const WORK_MODE: Record<string, string> = {
  office: 'Work from office',
  wfh: 'Work from home',
}
// Dispatch sits at a branch like anyone else — the goods arrive
// somewhere, and that somewhere is what their attendance is measured
// against.
const needsBranch = (role: string) =>
  role === 'sales' || role === 'branch_manager' || role === 'dispatch' || role === 'reception'

const emptyForm = (): Form => ({
  full_name: '',
  email: '',
  password: '',
  phone: '',
  role: 'sales',
  branch_id: '',
  department_id: '',
  designation: '',
  date_of_joining: '',
  work_mode: 'office',
})

function makePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#'
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => chars[n % chars.length]).join('')
}

const lastSeen = (iso?: string) => {
  if (!iso) return 'Never'
  const d = new Date(iso)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
}

// Call the manage-staff Edge Function
async function staffApi<T = unknown>(body: Record<string, unknown>): Promise<{ data?: T; error?: string }> {
  const { data, error } = await supabase.functions.invoke('manage-staff', { body })
  if (error) return { error: error.message }
  if (data?.error) return { error: data.error }
  return { data: data?.data as T }
}

export default function StaffManager() {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [roles, setRoles] = useState<Map<string, string>>(new Map())
  const [auth, setAuth] = useState<Map<string, AuthInfo>>(new Map())
  const [branches, setBranches] = useState<Option[]>([])
  const [departments, setDepartments] = useState<Option[]>([])
  const [allowedRoles, setAllowedRoles] = useState<string[]>([])
  const [myId, setMyId] = useState<string | null>(null)
  const [callerRole, setCallerRole] = useState('')
  const [modules, setModules] = useState<Module[]>([])
  const [roleDefaults, setRoleDefaults] = useState<Record<string, Perms>>({})
  const [userPerms, setUserPerms] = useState<Record<string, Perms>>({})
  const [permDraft, setPermDraft] = useState<Perms>({})

  const [q, setQ] = useState('')
  const [branchF, setBranchF] = useState('all')
  const [roleF, setRoleF] = useState('all')
  const [statusF, setStatusF] = useState<'active' | 'inactive' | 'all'>('active')

  const [editing, setEditing] = useState<Profile | 'new' | null>(null)
  const [form, setForm] = useState<Form>(emptyForm)
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  // A new department, typed in right where it is needed.
  const [newDept, setNewDept] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [{ data: u }, p, r, b, d, list, mods, rd, sp] = await Promise.all([
      authUser(),
      supabase
        .from('profiles')
        .select('id, emp_code, full_name, phone, branch_id, department_id, designation, date_of_joining, work_mode, is_active')
        .order('emp_code'),
      supabase.from('user_roles').select('user_id, role'),
      supabase.from('branches').select('id, name').eq('is_active', true).order('name'),
      supabase.from('departments').select('id, name').order('name'),
      staffApi<{ users: AuthInfo[]; allowedRoles: string[]; callerRole: string
                 departments?: Option[]; branches?: Option[] }>({ action: 'list' }),
      supabase.from('app_modules').select('key, label').eq('is_active', true).order('sort_order'),
      supabase.from('role_permission_defaults').select('role, perms'),
      supabase.from('staff_permissions').select('user_id, perms'),
    ])
    setMyId(u.user?.id ?? null)
    if (p.error) setMessage({ type: 'error', text: p.error.message })
    else if (list.error) setMessage({ type: 'error', text: list.error })
    setProfiles(p.data ?? [])
    setRoles(new Map((r.data ?? []).map((x) => [x.user_id, x.role])))
    // The lists come from the edge function first: it reads them with the
    // service key, so HR sees the same departments the Super Admin does.
    // Read straight from the tables, a read rule meant for the Super
    // Admin gave HR an empty list without any error. The direct reads stay
    // as the fallback for an older edge function that does not send them.
    setBranches(list.data?.branches ?? b.data ?? [])
    setDepartments(list.data?.departments ?? d.data ?? [])
    setAuth(new Map((list.data?.users ?? []).map((x) => [x.id, x])))
    setAllowedRoles(list.data?.allowedRoles ?? [])
    setCallerRole(list.data?.callerRole ?? '')
    setModules((mods.data ?? []) as Module[])
    setRoleDefaults(Object.fromEntries(((rd.data ?? []) as { role: string; perms: Perms }[]).map((x) => [x.role, x.perms ?? {}])))
    setUserPerms(Object.fromEntries(((sp.data ?? []) as { user_id: string; perms: Perms }[]).map((x) => [x.user_id, x.perms ?? {}])))
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const branchName = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches])
  const canManage = (p: Profile) => p.id === myId || allowedRoles.includes(roles.get(p.id) ?? '')

  const rows = profiles.filter((p) => {
    const role = roles.get(p.id) ?? ''
    const email = auth.get(p.id)?.email ?? ''
    const text = `${p.full_name} ${p.emp_code} ${email} ${p.phone ?? ''}`.toLowerCase()
    return (
      (!q || text.includes(q.toLowerCase())) &&
      (branchF === 'all' || p.branch_id === branchF) &&
      (roleF === 'all' || role === roleF) &&
      (statusF === 'all' || (statusF === 'active' ? p.is_active : !p.is_active))
    )
  })

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const p of profiles) if (p.is_active) c[roles.get(p.id) ?? ''] = (c[roles.get(p.id) ?? ''] ?? 0) + 1
    return c
  }, [profiles, roles])

  function openNew() {
    setEditing('new')
    setForm({ ...emptyForm(), password: makePassword(), role: allowedRoles.includes('sales') ? 'sales' : allowedRoles[0] ?? 'sales' })
    setFormError(null)
    setNewPassword('')
    setPermDraft({})
  }

  function openEdit(p: Profile) {
    setEditing(p)
    setForm({
      full_name: p.full_name,
      email: auth.get(p.id)?.email ?? '',
      password: '',
      phone: p.phone ?? '',
      role: roles.get(p.id) ?? 'sales',
      branch_id: p.branch_id ?? '',
      department_id: p.department_id ?? '',
      designation: p.designation ?? '',
      date_of_joining: p.date_of_joining ?? '',
      work_mode: p.work_mode ?? 'office',
    })
    setFormError(null)
    setNewPassword('')
    setPermDraft({ ...(userPerms[p.id] ?? {}) })
  }

  async function submit() {
    setFormError(null)
    if (!form.full_name.trim()) return setFormError('Name is required.')
    if (needsBranch(form.role) && !form.branch_id) return setFormError('Pick a branch for this role.')

    setBusy(true)
    if (editing === 'new') {
      const res = await staffApi({ action: 'create', ...form })
      setBusy(false)
      if (res.error) return setFormError(res.error)
      setMessage({ type: 'success', text: `${form.full_name} added. Share the email and password with them.` })
    } else if (editing) {
      const payload: Record<string, unknown> = {
        action: 'update',
        user_id: editing.id,
        full_name: form.full_name.trim(),
        phone: form.phone,
        branch_id: form.branch_id,
        department_id: form.department_id,
        designation: form.designation,
        date_of_joining: form.date_of_joining,
        work_mode: form.work_mode,
      }
      if (form.role !== roles.get(editing.id) && editing.id !== myId) payload.role = form.role
      const res = await staffApi(payload)
      if (res.error) {
        setBusy(false)
        return setFormError(res.error)
      }
      if (canGrant && editing.id !== myId) {
        const before = JSON.stringify(userPerms[editing.id] ?? {})
        if (JSON.stringify(permDraft) !== before) {
          const pr = await staffApi({ action: 'set_perms', user_id: editing.id, perms: permDraft })
          if (pr.error) {
            setBusy(false)
            return setFormError(pr.error)
          }
        }
      }
      setBusy(false)
      setMessage({ type: 'success', text: `${form.full_name} updated.` })
    }
    setEditing(null)
    load()
  }

  async function setActive(p: Profile, active: boolean) {
    const verb = active ? 'Activate' : 'Deactivate'
    if (!window.confirm(`${verb} ${p.full_name}? ${active ? 'They can log in again.' : 'They will not be able to log in. Their old data stays.'}`)) return
    setBusy(true)
    const res = await staffApi({ action: 'update', user_id: p.id, is_active: active })
    setBusy(false)
    if (res.error) return setFormError(res.error)
    setMessage({ type: 'success', text: `${p.full_name} ${active ? 'activated' : 'deactivated'}.` })
    setEditing(null)
    load()
  }

  async function resetPassword(p: Profile) {
    if (newPassword.length < 8) return setFormError('New password must be at least 8 characters.')
    setBusy(true)
    const res = await staffApi({ action: 'reset_password', user_id: p.id, password: newPassword })
    setBusy(false)
    if (res.error) return setFormError(res.error)
    setMessage({ type: 'success', text: `Password changed for ${p.full_name}. Share the new password with them.` })
    setNewPassword('')
  }

  // Super Admin and HR — the edge function checks it again. The new one is
  // picked for this person straight away: nobody adds a department except
  // to put somebody in it.
  async function addDepartment() {
    const name = (newDept ?? '').trim()
    if (name.length < 2) return setFormError('Give the department a name.')
    setBusy(true)
    const res = await staffApi<Option>({ action: 'add_department', name })
    setBusy(false)
    if (res.error || !res.data) return setFormError(res.error ?? 'Not added.')
    const made = res.data
    setDepartments((list) => [...list, made].sort((a, b) => a.name.localeCompare(b.name)))
    setForm((f) => ({ ...f, department_id: made.id }))
    setNewDept(null)
    setFormError(null)
  }

  async function changeEmail(p: Profile) {
    const email = form.email.trim().toLowerCase()
    const current = (auth.get(p.id)?.email ?? '').toLowerCase()
    if (email === current) return setFormError('This is already the login email.')
    if (!window.confirm(`Change the login email to ${email}? ${p.id === myId ? 'You will have to log in with the new email.' : `${p.full_name} must use the new email from now on.`}`)) return
    setBusy(true)
    const res = await staffApi({ action: 'change_email', user_id: p.id, email })
    setBusy(false)
    if (res.error) return setFormError(res.error)
    setMessage({ type: 'success', text: `Login email changed to ${email}.` })
    load()
  }

  const inputCls =
    'w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none disabled:opacity-60'
  const selectCls =
    'rounded-lg border border-[#2a2a2a] bg-[#161616] px-3 py-2 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500'

  const editingProfile = editing && editing !== 'new' ? editing : null
  const editingSelf = editingProfile?.id === myId

  // Who may hand out access at all: the Super Admin, and HR. The edge
  // function checks the same thing again — this only decides what shows.
  const canGrant = callerRole === 'super_admin' || callerRole === 'hr'
  // HR may give or take away only what HR has itself. Worked out the way
  // the screen shows anybody's switches: the role's defaults, with that
  // person's own overrides on top. The edge function reads the same two
  // rows from the database and refuses anything else, so a switch shown
  // here as locked could not have been saved anyway.
  const myHolds = useMemo<Perms>(() => {
    const myRole = myId ? roles.get(myId) ?? '' : ''
    return { ...(roleDefaults[myRole] ?? {}), ...(myId ? userPerms[myId] ?? {} : {}) }
  }, [myId, roles, roleDefaults, userPerms])
  const iHold = (key: string) => callerRole === 'super_admin' || myHolds[key] === true

  const roleDefault = (key: string) => Boolean(roleDefaults[form.role]?.[key])
  const effective = (key: string) => (key in permDraft ? permDraft[key] : roleDefault(key))
  const isOverride = (key: string) => key in permDraft && permDraft[key] !== roleDefault(key)
  function togglePerm(key: string) {
    if (!iHold(key)) return
    const next = !effective(key)
    setPermDraft((d) => {
      const copy = { ...d }
      if (next === roleDefault(key)) delete copy[key]
      else copy[key] = next
      return copy
    })
  }
  // Turn a whole department on or off in one go — only the switches the
  // caller holds; the rest of the group is left exactly as it was.
  function setMany(keys: string[], on: boolean) {
    setPermDraft((d) => {
      const copy = { ...d }
      for (const k of keys.filter(iHold)) {
        if (on === Boolean(roleDefaults[form.role]?.[k])) delete copy[k]
        else copy[k] = on
      }
      return copy
    })
  }

  const PermToggle = ({ k, label }: { k: string; label: string }) => {
    const on = effective(k)
    // Shown, not hidden: HR should see that the person has Settings even
    // if HR cannot change it. A switch that vanishes looks like "off".
    const locked = !iHold(k)
    return (
      <div className="min-w-[110px]">
        <p className={`mb-1.5 flex items-center gap-1 text-xs ${locked ? 'text-gray-500' : 'text-gray-300'}`}>
          {label}
          {isOverride(k) && <span className="text-[10px] text-orange-400">·</span>}
          {locked && <Lock size={10} className="text-gray-600" aria-label="Only the Super Admin can change this" />}
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={label}
          disabled={locked}
          title={locked ? 'You do not have this yourself, so only the Super Admin can change it' : undefined}
          onClick={() => togglePerm(k)}
          className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-40 ${
            on ? 'bg-orange-500' : 'bg-[#2a2a2a]'
          }`}
        >
          <span className={`h-5 w-5 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
        </button>
      </div>
    )
  }

  const shownModules = modules.filter((m) => (ROLE_MODULES[form.role] ?? []).includes(m.key))
  const moduleByKey = new Map(modules.map((m) => [m.key, m]))
  const isSubAdmin = Boolean(permDraft.is_subadmin)

  return (
    <div className="mx-auto max-w-6xl">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Employees</h1>
          <p className="mt-1 text-sm text-gray-400">Add staff, set their role and branch, and control who can log in.</p>
        </div>
        <button
          onClick={openNew}
          disabled={allowedRoles.length === 0}
          className="flex w-fit items-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-50"
        >
          <Plus size={16} /> Add staff
        </button>
      </div>

      {/* Role counts.
          The order is set here, but anything in ROLE_LABEL that is not
          named gets a tile anyway — Design Team was missing for months
          because this list was written before designers existed, and a
          hand-written list of roles will fall behind again. */}
      <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#242424] bg-[#242424] sm:grid-cols-3 lg:grid-cols-5">
        {ROLE_TILES.map((r) => (
          <button key={r} onClick={() => setRoleF(roleF === r ? 'all' : r)} className={`bg-[#151515] px-5 py-4 text-left hover:bg-[#1a1a1a] ${roleF === r ? 'ring-1 ring-inset ring-orange-500' : ''}`}>
            <p className="text-xs text-gray-400">{ROLE_LABEL[r]}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{counts[r] ?? 0}</p>
          </button>
        ))}
      </div>

      {message && (
        <div
          className={`mt-5 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            message.type === 'success' ? 'border-green-900 bg-green-950/40 text-green-300' : 'border-red-900 bg-red-950/40 text-red-300'
          }`}
        >
          {message.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          {message.text}
        </div>
      )}

      {/* Filters */}
      <div className="mt-6 flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, code, phone" className={`${inputCls} pl-9`} />
        </div>
        <select value={branchF} onChange={(e) => setBranchF(e.target.value)} className={selectCls} aria-label="Branch">
          <option value="all">All branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <select value={roleF} onChange={(e) => setRoleF(e.target.value)} className={selectCls} aria-label="Role">
          <option value="all">All roles</option>
          {Object.entries(ROLE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <select value={statusF} onChange={(e) => setStatusF(e.target.value as typeof statusF)} className={selectCls} aria-label="Status">
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">All</option>
        </select>
      </div>

      {/* Table */}
      <section className={`mt-4 overflow-x-auto rounded-2xl border border-[#242424] bg-[#151515] ${loading ? 'opacity-50' : ''}`}>
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-[#242424] text-left text-gray-400">
              <th className="px-5 py-3 font-normal">Code</th>
              <th className="py-3 pr-4 font-normal">Name</th>
              <th className="py-3 pr-4 font-normal">Email</th>
              <th className="py-3 pr-4 font-normal">Role</th>
              <th className="py-3 pr-4 font-normal">Branch</th>
              <th className="py-3 pr-4 font-normal">Works</th>
              <th className="py-3 pr-4 font-normal">Last login</th>
              <th className="py-3 pr-5 text-right font-normal">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-gray-500">No employees match these filters.</td>
              </tr>
            ) : (
              rows.map((p) => {
                const role = roles.get(p.id) ?? ''
                const manageable = canManage(p)
                const wfh = p.work_mode === 'wfh'
                return (
                  <tr
                    key={p.id}
                    onClick={() => manageable && openEdit(p)}
                    className={`border-b border-[#1c1c1c] last:border-0 ${manageable ? 'cursor-pointer hover:bg-[#1a1a1a]' : ''}`}
                  >
                    <td className="px-5 py-3 font-mono text-xs text-gray-400">{p.emp_code}</td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">
                        {p.full_name}
                        {p.id === myId && <span className="ml-2 text-xs text-orange-400">(you)</span>}
                      </p>
                      <p className="text-xs text-gray-500">{p.designation || '—'}</p>
                    </td>
                    <td className="py-3 pr-4 text-gray-300">{auth.get(p.id)?.email ?? '—'}</td>
                    <td className="py-3 pr-4">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs ${ROLE_CHIP[role] ?? ROLE_CHIP.sales}`}>{ROLE_LABEL[role] ?? role}</span>
                      {/* Who handles printing, without opening anyone. One
                          person usually does, and this is how you find them. */}
                      {userPerms[p.id]?.mod_print_jobs === true && (
                        <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-orange-950/60 px-2 py-0.5 text-[11px] text-orange-300">
                          <Printer size={11} /> Printing
                        </span>
                      )}
                      {/* And who checks what comes back from the printer.
                          Same reason as the chip above: one or two people
                          do this, and this is how you find them without
                          opening anyone. */}
                      {userPerms[p.id]?.mod_dispatch === true && (
                        <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sky-950/60 px-2 py-0.5 text-[11px] text-sky-300">
                          <Truck size={11} /> Dispatch
                        </span>
                      )}
                      {userPerms[p.id]?.mod_digital === true && (
                        <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-fuchsia-950/60 px-2 py-0.5 text-[11px] text-fuchsia-300">
                          <Megaphone size={11} /> Digital
                        </span>
                      )}
                      {Object.keys(userPerms[p.id] ?? {}).length > 0 && <span className="ml-2 text-[10px] text-orange-400">custom</span>}
                    </td>
                    <td className="py-3 pr-4 text-gray-400">{branchName.get(p.branch_id ?? '') ?? '—'}</td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1.5 text-xs text-gray-400">
                        {wfh ? <Home size={13} /> : <Building2 size={13} />}
                        {wfh ? 'Home' : 'Office'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-gray-400">{lastSeen(auth.get(p.id)?.last_sign_in_at)}</td>
                    <td className="py-3 pr-5 text-right">
                      <span className="inline-flex items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs ${p.is_active ? 'bg-green-950/60 text-green-400' : 'bg-red-950/40 text-red-400'}`}>
                          {p.is_active ? 'Active' : 'Inactive'}
                        </span>
                        {!manageable && <Lock size={14} className="text-gray-600" aria-label="You can't edit this account" />}
                      </span>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </section>

      {/* Add / edit panel */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6" onClick={() => !busy && setEditing(null)}>
          <div className="absolute inset-0 bg-black/70" />
          <aside
            className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#242424] bg-[#121212]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#222] bg-[#171717] px-6 py-4">
              <div>
                <h2 className="font-semibold">{editing === 'new' ? 'Add staff' : editing.full_name}</h2>
                {editingProfile && <p className="text-xs text-gray-500">{editingProfile.emp_code}</p>}
              </div>
              <button onClick={() => setEditing(null)} className="rounded-lg p-2 text-gray-400 hover:text-white" aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {formError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-300">
                  <AlertCircle size={15} /> {formError}
                </div>
              )}

              <Field label="Full name *">
                <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Email (used to log in) *">
                <div className="flex gap-2">
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} />
                  {editingProfile && form.email.trim().toLowerCase() !== (auth.get(editingProfile.id)?.email ?? '').toLowerCase() && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => changeEmail(editingProfile)}
                      className="whitespace-nowrap rounded-lg border border-orange-500/60 px-3 text-sm text-orange-400 hover:bg-orange-500/10 disabled:opacity-50"
                    >
                      Change
                    </button>
                  )}
                </div>
                {editingProfile && (
                  <p className="mt-1 text-xs text-gray-500">
                    Changing this changes the login email straight away. "Save changes" does not touch it.
                  </p>
                )}
              </Field>
              {editing === 'new' && (
                <Field label="Password *">
                  <div className="flex gap-2">
                    <input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={`${inputCls} font-mono`} />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, password: makePassword() })}
                      className="rounded-lg border border-[#2a2a2a] px-3 text-gray-400 hover:text-white"
                      aria-label="Generate password"
                      title="Generate password"
                    >
                      <Wand2 size={16} />
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">At least 8 characters. Copy it now, you'll need to share it.</p>
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Role *">
                  <select value={form.role} disabled={editingSelf} onChange={(e) => setForm({ ...form, role: e.target.value })} className={inputCls}>
                    {(editingSelf ? [form.role] : allowedRoles).map((r) => (
                      <option key={r} value={r}>{ROLE_LABEL[r] ?? r}</option>
                    ))}
                  </select>
                </Field>
                <Field label={needsBranch(form.role) ? 'Branch *' : 'Branch'}>
                  <select value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })} className={inputCls}>
                    <option value="">—</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Phone">
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} inputMode="tel" />
                </Field>
                <Field label="Department">
                  {newDept === null ? (
                    <>
                      <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} className={inputCls}>
                        <option value="">—</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                      {canGrant && (
                        <button
                          type="button"
                          onClick={(e) => { e.preventDefault(); setNewDept('') }}
                          className="mt-1 flex items-center gap-1 text-xs text-orange-400 hover:underline"
                        >
                          <Plus size={12} /> New department
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="flex gap-2">
                      <input
                        value={newDept}
                        autoFocus
                        onChange={(e) => setNewDept(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); void addDepartment() }
                          if (e.key === 'Escape') { e.preventDefault(); setNewDept(null) }
                        }}
                        placeholder="e.g. Digital Marketing"
                        className={inputCls}
                      />
                      <button
                        type="button"
                        disabled={busy || newDept.trim().length < 2}
                        onClick={(e) => { e.preventDefault(); void addDepartment() }}
                        className="whitespace-nowrap rounded-lg border border-orange-500/60 px-3 text-sm text-orange-400 hover:bg-orange-500/10 disabled:opacity-50"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.preventDefault(); setNewDept(null) }}
                        className="rounded-lg px-2 text-gray-400 hover:text-white"
                        aria-label="Cancel"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  )}
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Designation">
                  <input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="e.g. Sales Executive" className={inputCls} />
                </Field>
                <Field label="Date of joining">
                  <DateField value={form.date_of_joining} onChange={(v) => setForm({ ...form, date_of_joining: v })} placeholder="Not set" />
                </Field>
              </div>

              <Field label="Works from">
                <select value={form.work_mode} onChange={(e) => setForm({ ...form, work_mode: e.target.value })} className={inputCls}>
                  {Object.entries(WORK_MODE).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  This picks their daily work norms — calls, quality calls, follow-ups, and leads to find.
                </p>
              </Field>

              {/*
                Printing Media.

                A box of its own, above the permission grid, and only for a
                designer. Choosing who handles printing is a decision about
                what someone's job is — hiding it among twenty switches
                called "what they can open" is how it would be missed, and
                it was.

                Turning it on hands over the register itself. The three
                extras below it are separate because most of the time the
                answer to them is no.
              */}
              {editingProfile && canGrant && !editingSelf && form.role === 'design_team' && (
                <div className="border-t border-[#222] pt-4">
                  <div className="rounded-xl border border-[#242424] bg-[#151515] p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-medium text-white">
                          <Printer size={15} className="text-orange-400" /> Printing Media
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          This designer keeps the print register — what went to which printer, and whether
                          the mail has gone out. It appears in their sidebar as soon as this is on.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={effective('mod_print_jobs')}
                        aria-label="Printing Media"
                        disabled={!iHold('mod_print_jobs')}
                        title={!iHold('mod_print_jobs') ? 'You do not have this yourself, so only the Super Admin can change it' : undefined}
                        onClick={() => togglePerm('mod_print_jobs')}
                        className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 ${
                          effective('mod_print_jobs') ? 'bg-orange-500' : 'bg-[#2a2a2a]'
                        }`}
                      >
                        <span className={`h-5 w-5 rounded-full bg-white transition-transform ${effective('mod_print_jobs') ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>

                    {effective('mod_print_jobs') && (
                      <div className="mt-4 border-t border-[#242424] pt-4">
                        <p className="mb-3 text-xs text-gray-500">On top of that, they may also:</p>
                        <div className="flex flex-wrap gap-x-5 gap-y-4">
                          {Object.entries(PRINT_ACTION_LABEL).map(([k, label]) => (
                            <PermToggle key={k} k={k} label={label} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/*
                Project coordinator.

                There is no "project coordinator" role in this CRM, and
                inventing one would mean every screen learning about it.
                The job is really one decision — may this person grant a
                designer more time on a job — so it is one switch. If
                somebody else takes the job tomorrow, it moves with a
                click rather than a migration.

                Its own box, not a tick among "what they can open",
                because it is a decision about someone's job. That is the
                same mistake Printing Media was hidden by, once.
              */}
              {editingProfile && canGrant && !editingSelf && form.role === 'design_team' && (
                <div className="border-t border-[#222] pt-4">
                  <div className="rounded-xl border border-[#242424] bg-[#151515] p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-medium text-white">
                          <Clock3 size={15} className="text-orange-400" /> Project coordinator
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          Decides when a designer may have more time on a job. Approved minutes are added
                          to that one task, so its overrun penalty does not count them. They cannot
                          approve their own request.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={effective('extra_time_approve')}
                        aria-label="Approve extra time"
                        disabled={!iHold('extra_time_approve')}
                        title={!iHold('extra_time_approve') ? 'You do not have this yourself, so only the Super Admin can change it' : undefined}
                        onClick={() => togglePerm('extra_time_approve')}
                        className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 ${
                          effective('extra_time_approve') ? 'bg-orange-500' : 'bg-[#2a2a2a]'
                        }`}
                      >
                        <span className={`h-5 w-5 rounded-full bg-white transition-transform ${effective('extra_time_approve') ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/*
                Dispatch & QC.

                Its own box, above the grid, for the same reason Printing
                Media has one: this is a decision about what somebody's
                job is, not one more thing they are allowed to open.

                It is a switch rather than a role because the two people
                who check the goods are not a department. One sits in
                sales, one came from design, and the work is the same
                either way. Turning it on hands them every job work in
                the CRM — they cannot check a lot they cannot see.

                Not shown for the Dispatch role itself: it is already the
                default there, and a switch that only ever says yes is a
                switch nobody should have to find.
              */}
              {editingProfile && canGrant && !editingSelf
                && form.role !== 'dispatch' && form.role !== 'accounts' && (
                <div className="border-t border-[#222] pt-4">
                  <div className="rounded-xl border border-[#242424] bg-[#151515] p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-medium text-white">
                          <Truck size={15} className="text-orange-400" /> Dispatch &amp; QC
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          They check what comes back from the printer before it goes to the client.
                          This shows them every job work in the CRM, whatever their role — there is no
                          checking a lot you cannot see.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={effective('mod_dispatch')}
                        aria-label="Dispatch and QC"
                        disabled={!iHold('mod_dispatch')}
                        title={!iHold('mod_dispatch') ? 'You do not have this yourself, so only the Super Admin can change it' : undefined}
                        onClick={() => togglePerm('mod_dispatch')}
                        className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 ${
                          effective('mod_dispatch') ? 'bg-orange-500' : 'bg-[#2a2a2a]'
                        }`}
                      >
                        <span className={`h-5 w-5 rounded-full bg-white transition-transform ${effective('mod_dispatch') ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>

                    {effective('mod_dispatch') && (
                      <div className="mt-4 border-t border-[#242424] pt-4">
                        <p className="mb-3 text-xs text-gray-500">On top of that, they may also:</p>
                        <div className="flex flex-wrap gap-x-5 gap-y-4">
                          {Object.entries(DISPATCH_ACTION_LABEL).map(([k, label]) => (
                            <PermToggle key={k} k={k} label={label} />
                          ))}
                        </div>
                        {!effective('mod_job_works') && (
                          <p className="mt-3 rounded-lg border border-amber-900/40 bg-amber-950/15 px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
                            Job Work Orders is still off for this person, so nothing will appear in
                            their sidebar. Switch it on below.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/*
                Digital.

                Its own box, like Printing Media and Dispatch & QC: who runs
                a client's social pages is a decision about someone's job.
                Offered to anyone in the Digital department, whatever their
                role — and to anyone who already has it, so a switch that is
                on never disappears because a department was changed.
              */}
              {editingProfile && canGrant && !editingSelf
                && (form.role === 'digital' || isDigitalDept(departments.find((d) => d.id === form.department_id)?.name) || effective('mod_digital')) && (
                <div className="border-t border-[#222] pt-4">
                  <div className="rounded-xl border border-[#242424] bg-[#151515] p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-medium text-white">
                          <Megaphone size={15} className="text-orange-400" /> Digital
                        </p>
                        <p className="mt-1 text-xs text-gray-400">
                          Runs clients&rsquo; Facebook and Instagram from the CRM — their workspaces, pages
                          and posts. They see only the client workspaces they are put in.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={effective('mod_digital')}
                        aria-label="Digital"
                        disabled={!iHold('mod_digital')}
                        title={!iHold('mod_digital') ? 'You do not have this yourself, so only the Super Admin can change it' : undefined}
                        onClick={() => togglePerm('mod_digital')}
                        className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 ${
                          effective('mod_digital') ? 'bg-orange-500' : 'bg-[#2a2a2a]'
                        }`}
                      >
                        <span className={`h-5 w-5 rounded-full bg-white transition-transform ${effective('mod_digital') ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>

                    {effective('mod_digital') && (
                      <div className="mt-4 border-t border-[#242424] pt-4">
                        <p className="mb-3 text-xs text-gray-500">On top of that, they may also:</p>
                        <div className="flex flex-wrap gap-x-5 gap-y-4">
                          {Object.entries(DIGITAL_ACTION_LABEL).map(([k, label]) => (
                            <PermToggle key={k} k={k} label={label} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {editingProfile && canGrant && !editingSelf && (
                <div className="border-t border-[#222] pt-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="flex items-center gap-2 text-sm font-medium text-gray-300">
                      <ShieldCheck size={15} /> What they can open
                    </p>
                    <label className={`flex items-center gap-2 text-sm ${iHold('is_subadmin') ? 'cursor-pointer text-gray-300' : 'cursor-not-allowed text-gray-500'}`}>
                      <input
                        type="checkbox"
                        checked={isSubAdmin}
                        disabled={!iHold('is_subadmin')}
                        onChange={(e) =>
                          setPermDraft((d) => {
                            const copy = { ...d }
                            if (e.target.checked) copy.is_subadmin = true
                            else delete copy.is_subadmin
                            return copy
                          })
                        }
                        className="h-4 w-4 accent-orange-500"
                      />
                      Sub admin (admin area)
                    </label>
                  </div>

                  {/* Said once, up front, so a locked switch is not a mystery. */}
                  {callerRole === 'hr' && (
                    <p className="mb-3 flex items-start gap-2 rounded-lg border border-[#2a2a2a] bg-[#161616] px-3 py-2 text-xs leading-relaxed text-gray-400">
                      <Lock size={12} className="mt-0.5 shrink-0" />
                      You can give or take away only what you have yourself. The locked ones are the
                      Super Admin&rsquo;s to change.
                    </p>
                  )}

                  {isSubAdmin ? (
                    <>
                      <p className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-xs text-orange-300">
                        They open the admin area with the sidebar, same as you. Tick only the departments they
                        should find there — the rest will not appear at all.
                      </p>

                      {ADMIN_GROUPS.map((g) => {
                        const items = g.keys.map((k) => moduleByKey.get(k)).filter(Boolean) as Module[]
                        if (items.length === 0) return null
                        // "All on" means all the ones this person may switch.
                        const mine = items.filter((m) => iHold(m.key))
                        const allOn = mine.length > 0 && mine.every((m) => effective(m.key))
                        return (
                          <div key={g.title} className="mt-5">
                            <div className="mb-2.5 flex items-center gap-3">
                              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{g.title}</p>
                              {mine.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setMany(items.map((m) => m.key), !allOn)}
                                  className="text-[11px] text-orange-400 hover:underline"
                                >
                                  {allOn ? 'Turn all off' : 'Turn all on'}
                                </button>
                              )}
                            </div>
                            {g.note && (
                              <p className="mb-3 rounded-lg border border-[#2a2a2a] bg-[#161616] px-3 py-2 text-[11px] leading-relaxed text-gray-400">
                                {g.note}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-x-5 gap-y-4">
                              {items.map((m) => <PermToggle key={m.key} k={m.key} label={m.label} />)}
                            </div>
                          </div>
                        )
                      })}
                    </>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-x-5 gap-y-4">
                        {shownModules.map((m) => <PermToggle key={m.key} k={m.key} label={m.label} />)}
                      </div>
                      {effective('payroll_approve') && effective('mod_payroll') && (
                        <p className="mt-3 rounded-lg border border-amber-900/40 bg-amber-950/15 px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
                          This person both prepares payroll and approves it. The database
                          still refuses to let anybody approve a month they submitted, so
                          nothing breaks — but the checking step now has nobody in it.
                        </p>
                      )}
                    </>
                  )}

                  {/* What they may do inside a module they can open */}
                  {effective('mod_leads') && (
                    <>
                      <p className="mb-3 mt-5 text-sm font-medium text-gray-300">Inside leads</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-4">
                        {Object.entries(ACTION_LABEL).map(([k, label]) => <PermToggle key={k} k={k} label={label} />)}
                      </div>
                    </>
                  )}

                  {effective('mod_tasks') && (
                    <>
                      <p className="mb-3 mt-5 text-sm font-medium text-gray-300">Inside tasks</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-4">
                        {Object.entries(TASK_ACTION_LABEL).map(([k, label]) => <PermToggle key={k} k={k} label={label} />)}
                      </div>
                    </>
                  )}

                  {effective('mod_projects') && (
                    <>
                      <p className="mb-3 mt-5 text-sm font-medium text-gray-300">Inside projects</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-4">
                        {Object.entries(PROJECT_ACTION_LABEL).map(([k, label]) => <PermToggle key={k} k={k} label={label} />)}
                      </div>
                    </>
                  )}

                  {effective('mod_customers') && (
                    <>
                      <p className="mb-3 mt-5 text-sm font-medium text-gray-300">Inside customers</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-4">
                        {Object.entries(CUSTOMER_ACTION_LABEL).map(([k, label]) => <PermToggle key={k} k={k} label={label} />)}
                      </div>
                    </>
                  )}

                  {effective('mod_quotations') && (
                    <>
                      <p className="mb-3 mt-5 text-sm font-medium text-gray-300">Inside quotations</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-4">
                        {Object.entries(QUOTE_ACTION_LABEL).map(([k, label]) => <PermToggle key={k} k={k} label={label} />)}
                      </div>
                    </>
                  )}

                  {effective('mod_job_works') && (
                    <>
                      <p className="mb-3 mt-5 text-sm font-medium text-gray-300">Inside job work</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-4">
                        {Object.entries(JOB_WORK_ACTION_LABEL).map(([k, label]) => <PermToggle key={k} k={k} label={label} />)}
                      </div>
                      {effective('dispatch_qc') && effective('job_work_payment') && (
                        <p className="mt-3 rounded-lg border border-amber-900/40 bg-amber-950/15 px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
                          This person both passes the quality check and settles the vendor. Nothing
                          breaks, but the lot they sent back is now paid for by the same hand that
                          rejected it.
                        </p>
                      )}
                    </>
                  )}

                  {/* A designer's print rights live in the box above, so they
                      are not repeated here. */}
                  {effective('mod_print_jobs') && form.role !== 'design_team' && (
                    <>
                      <p className="mb-3 mt-5 text-sm font-medium text-gray-300">Inside Printing Media</p>
                      <div className="flex flex-wrap gap-x-5 gap-y-4">
                        {Object.entries(PRINT_ACTION_LABEL).map(([k, label]) => <PermToggle key={k} k={k} label={label} />)}
                      </div>
                    </>
                  )}

                  <div className="mt-4 flex items-center gap-3 text-xs">
                    <span className="text-gray-500">Orange dot means it differs from the {ROLE_LABEL[form.role] ?? form.role} default.</span>
                    {Object.keys(permDraft).length > 0 && (
                      <button
                        type="button"
                        // HR resets only what HR may change; anything else the
                        // Super Admin set stays exactly as it is.
                        onClick={() => setPermDraft((d) => callerRole === 'super_admin'
                          ? {}
                          : Object.fromEntries(Object.entries(d).filter(([k]) => !iHold(k))))}
                        className="ml-auto text-orange-400 hover:underline"
                      >
                        Reset to role default
                      </button>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-gray-500">Saved with "Save changes".</p>
                </div>
              )}

              {editingProfile && (
                <>
                  <div className="border-t border-[#222] pt-4">
                    <p className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-300">
                      <KeyRound size={15} /> Reset password
                    </p>
                    <div className="flex gap-2">
                      <input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" className={`${inputCls} font-mono`} />
                      <button type="button" onClick={() => setNewPassword(makePassword())} className="rounded-lg border border-[#2a2a2a] px-3 text-gray-400 hover:text-white" aria-label="Generate password">
                        <Wand2 size={16} />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => resetPassword(editingProfile)}
                        className="whitespace-nowrap rounded-lg border border-orange-500/60 px-3 text-sm text-orange-400 hover:bg-orange-500/10 disabled:opacity-50"
                      >
                        Set
                      </button>
                    </div>
                  </div>

                  {!editingSelf && (
                    <div className="border-t border-[#222] pt-4">
                      {editingProfile.is_active ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setActive(editingProfile, false)}
                          className="flex items-center gap-2 rounded-lg border border-red-900 px-3 py-2 text-sm text-red-400 hover:bg-red-950/40 disabled:opacity-50"
                        >
                          <UserX size={15} /> Deactivate (block login)
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setActive(editingProfile, true)}
                          className="flex items-center gap-2 rounded-lg border border-green-900 px-3 py-2 text-sm text-green-400 hover:bg-green-950/40 disabled:opacity-50"
                        >
                          <UserCheck size={15} /> Activate again
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex justify-end gap-3 border-t border-[#222] px-6 py-4">
              <button onClick={() => setEditing(null)} className="rounded-lg px-4 py-2 text-sm text-gray-400 hover:text-white">
                Cancel
              </button>
              <button
                onClick={submit}
                disabled={busy}
                className="rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-black hover:bg-orange-400 disabled:opacity-60"
              >
                {busy ? 'Saving…' : editing === 'new' ? 'Create account' : 'Save changes'}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-gray-400">{label}</span>
      {children}
    </label>
  )
}