import { useMemo, useState } from 'react'
import { ChevronRight, Plus, Search } from 'lucide-react'
import type { WorkspaceRow } from '../../lib/digital'

/*
  Every client workspace the person can see, as one table: how many pages
  are connected, any that expired (need the client to connect again), what
  is on the calendar, and the team size. Click a row to open it.
*/
type Sort = 'name' | 'connected' | 'expired' | 'scheduled'

export default function AllWorkspaces({ list, onOpen, onNew }: {
  list: WorkspaceRow[] | null
  onOpen: (id: string) => void
  onNew?: () => void
}) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('name')
  const [showOff, setShowOff] = useState(false)

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    const r = (list ?? [])
      .filter((w) => showOff || w.is_active)
      .filter((w) => !s || `${w.name} ${w.company_name} ${w.code}`.toLowerCase().includes(s))
    return [...r].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : (b[sort] as number) - (a[sort] as number)))
  }, [list, q, sort, showOff])

  const total = (k: 'connected' | 'expired' | 'scheduled') => (list ?? []).reduce((n, w) => n + (w[k] ?? 0), 0)
  const th = (k: Sort, label: string, right = false) => (
    <th className={`px-4 py-2.5 font-medium ${right ? 'text-right' : 'text-left'}`}>
      <button onClick={() => setSort(k)} className={sort === k ? 'text-orange-300' : 'hover:text-white'}>{label}</button>
    </th>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Client workspaces</h1>
          <p className="mt-0.5 text-xs text-gray-500">
            {(list ?? []).length} clients · {total('connected')} pages connected
            {total('expired') ? <span className="text-red-400"> · {total('expired')} expired</span> : null}
          </p>
        </div>
        <div className="relative ml-auto min-w-[200px]">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#151515] py-2 pl-8 pr-3 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
        </div>
        <label className="flex items-center gap-2 text-xs text-gray-400">
          <input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} className="accent-orange-500" /> Show switched off
        </label>
        {onNew && (
          <button onClick={onNew} className="flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-black hover:bg-orange-400">
            <Plus size={15} /> New workspace
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#242424]">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-[#161616] text-xs text-gray-500">
            <tr>
              {th('name', 'Client')}
              {th('connected', 'Pages', true)}
              {th('expired', 'Expired', true)}
              {th('scheduled', 'Scheduled', true)}
              <th className="px-4 py-2.5 text-right font-medium">Team</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {list === null && <tr><td colSpan={6} className="py-10 text-center text-gray-500">Loading…</td></tr>}
            {rows.map((w) => (
              <tr key={w.id} onClick={() => onOpen(w.id)} className="cursor-pointer border-t border-[#1f1f1f] hover:bg-[#161616]">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-orange-500/15 text-[11px] font-bold text-orange-300">
                      {w.name.trim().slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className={`truncate ${w.is_active ? 'text-white' : 'text-gray-500'}`}>{w.name}</p>
                      <p className="text-[11px] text-gray-500">{w.code}{!w.is_member && ' · not a member'}{!w.is_active && ' · switched off'}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-right text-gray-200">{w.connected}</td>
                <td className={`px-4 py-3 text-right ${w.expired ? 'font-semibold text-red-400' : 'text-gray-600'}`}>{w.expired || '—'}</td>
                <td className="px-4 py-3 text-right text-gray-200">{w.scheduled || <span className="text-gray-600">—</span>}</td>
                <td className="px-4 py-3 text-right text-gray-400">{w.members}</td>
                <td className="pr-3 text-gray-600"><ChevronRight size={16} /></td>
              </tr>
            ))}
            {list && rows.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-gray-500">No client matches.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}