import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Download, Landmark, Loader2, Search } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { DateField } from '../DateField'
import { downloadXlsx } from '../../lib/xlsx'
import { fmtDate, inr, markTdsSeen, todayIST, type TdsRow } from './financeUtils'

/*
  TDS — what clients cut from their payments.

  The money is not lost: it is deposited with the government against our
  PAN, and comes back through the tax return. But only if the client
  actually deposited it. So every line here waits for one tick: "seen in
  26AS". A line still unticked after the quarter's return is a client to
  chase for their certificate (Form 16A).

  Written by Accounts when confirming a payment. Read-only here except
  for the tick.
*/

// Indian financial year quarters: Q1 Apr–Jun … Q4 Jan–Mar.
function quarterOf(d: Date) {
  const m = d.getMonth()                       // 0 = Jan
  const startMonth = m >= 3 ? Math.floor((m - 3) / 3) * 3 + 3 : 0
  const y = d.getFullYear()
  const from = new Date(y, startMonth, 1)
  const to = new Date(y, startMonth + 3, 0)
  return { from, to }
}
const iso = (d: Date) => d.toLocaleDateString('en-CA')

function ranges() {
  const now = new Date(todayIST() + 'T00:00:00')
  const q = quarterOf(now)
  const lq = quarterOf(new Date(q.from.getFullYear(), q.from.getMonth() - 1, 1))
  const fyStart = new Date(now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1, 3, 1)
  const fyEnd = new Date(fyStart.getFullYear() + 1, 2, 31)
  return [
    { key: 'q', label: 'This quarter', from: iso(q.from), to: iso(q.to) },
    { key: 'lq', label: 'Last quarter', from: iso(lq.from), to: iso(lq.to) },
    { key: 'fy', label: 'This year (FY)', from: iso(fyStart), to: iso(fyEnd) },
    { key: 'all', label: 'All', from: '', to: '' },
  ]
}

// The PAN sits inside a GSTIN: characters 3 to 12.
const panOf = (gstin: string | null) => (gstin && gstin.length >= 12 ? gstin.slice(2, 12).toUpperCase() : '')

export default function TdsBoard() {
  const R = useMemo(ranges, [])
  const [period, setPeriod] = useState('fy')
  const [from, setFrom] = useState(R[2].from)
  const [to, setTo] = useState(R[2].to)
  const [onlyOpen, setOnlyOpen] = useState(false)
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<TdsRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase.rpc('tds_list', { p_from: from || null, p_to: to || null })
    setLoading(false)
    if (error) return setMsg({ ok: false, text: error.message })
    setRows((data ?? []) as TdsRow[])
  }, [from, to])

  useEffect(() => { void load() }, [load])

  function pick(key: string) {
    const r = R.find((x) => x.key === key)!
    setPeriod(key); setFrom(r.from); setTo(r.to)
  }

  async function tick(r: TdsRow) {
    setBusy(r.id)
    const res = await markTdsSeen(r.id, !r.seen)
    setBusy('')
    if (!res.ok) return setMsg({ ok: false, text: res.reason })
    setRows((list) => list.map((x) => (x.id === r.id ? { ...x, seen: !r.seen } : x)))
  }

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return rows.filter((r) => {
      if (onlyOpen && r.seen) return false
      if (!t) return true
      return [r.customer_name, r.gstin, r.project_code, r.project_title].join(' ').toLowerCase().includes(t)
    })
  }, [rows, onlyOpen, q])

  const total = shown.reduce((n, r) => n + Number(r.tds), 0)
  const seen = shown.filter((r) => r.seen).reduce((n, r) => n + Number(r.tds), 0)
  const open = total - seen

  // Per quarter, for the CA.
  const byQuarter = useMemo(() => {
    const m = new Map<string, { tds: number; seen: number; n: number }>()
    for (const r of shown) {
      const x = m.get(r.quarter) ?? { tds: 0, seen: 0, n: 0 }
      x.tds += Number(r.tds); x.n++
      if (r.seen) x.seen += Number(r.tds)
      m.set(r.quarter, x)
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [shown])

  function toExcel() {
    downloadXlsx(`tds_${from || 'start'}_to_${to || 'today'}`, [
      {
        name: 'TDS',
        columns: [
          { header: 'Paid on', kind: 'date', width: 12 }, { header: 'Quarter', width: 14 },
          { header: 'Client', width: 28 }, { header: 'GSTIN', width: 18 }, { header: 'PAN', width: 12 },
          { header: 'Project', width: 10 }, { header: 'Branch', width: 8 },
          { header: 'Received in bank', kind: 'money', width: 16 }, { header: 'TDS', kind: 'money', width: 12 },
          { header: 'In 26AS', width: 9 },
        ],
        rows: shown.map((r) => [
          r.paid_on, r.quarter, r.customer_name, r.gstin ?? '', panOf(r.gstin), r.project_code, r.branch_code ?? '',
          Number(r.received), Number(r.tds), r.seen ? 'Yes' : 'No',
        ]),
        total: ['Total', null, `${shown.length} payments`, null, null, null, null,
                shown.reduce((n, r) => n + Number(r.received), 0), total, null],
      },
      {
        name: 'By quarter',
        columns: [{ header: 'Quarter', width: 16 }, { header: 'TDS', kind: 'money', width: 14 },
                  { header: 'Seen in 26AS', kind: 'money', width: 14 }, { header: 'Not yet', kind: 'money', width: 14 }],
        rows: byQuarter.map(([k, v]) => [k, v.tds, v.seen, v.tds - v.seen]),
        total: ['Total', total, seen, open],
      },
    ])
  }

  const pickCls = 'rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none'
  const th = 'border-b border-[#242424] px-4 py-3 font-normal'
  const td = 'border-t border-[#202020] px-4 py-2.5'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-white">
            <Landmark size={22} className="text-orange-400" /> TDS
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            What clients cut from their payments. Tick each one once it shows in Form 26AS.
          </p>
        </div>
        <button onClick={toExcel} disabled={shown.length === 0}
          className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] px-3 py-2 text-sm text-gray-300 hover:text-white disabled:opacity-40">
          <Download size={15} /> Excel
        </button>
      </div>

      {msg && (
        <div className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
          {msg.ok ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />} {msg.text}
        </div>
      )}

      <section className="grid gap-px overflow-hidden rounded-xl border border-[#242424] bg-[#242424] sm:grid-cols-3">
        <Fig label="TDS cut" value={inr(total)} note={`${shown.length} payments`} />
        <Fig label="Seen in 26AS" value={inr(seen)} tone="text-gray-200" />
        <Fig label="Not seen yet" value={inr(open)} tone={open > 0 ? 'text-orange-300' : 'text-gray-200'}
             note={open > 0 ? 'ask these clients for Form 16A' : 'all accounted for'} />
      </section>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex rounded-lg border border-[#2a2a2a] p-0.5">
          {R.map((p) => (
            <button key={p.key} onClick={() => pick(p.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${period === p.key ? 'bg-orange-500/15 text-orange-300' : 'text-gray-400 hover:text-white'}`}>
              {p.label}
            </button>
          ))}
        </div>
        <label className="text-xs text-gray-500">
          From
          <DateField value={from} onChange={(v) => { setFrom(v ?? ''); setPeriod('custom') }} className="mt-1 w-40" placeholder="The start" />
        </label>
        <label className="text-xs text-gray-500">
          to
          <DateField value={to} onChange={(v) => { setTo(v ?? ''); setPeriod('custom') }} className="mt-1 w-40" placeholder="Today" />
        </label>
        <button onClick={() => setOnlyOpen((v) => !v)} aria-pressed={onlyOpen}
          className={`${pickCls} ${onlyOpen ? 'border-orange-500/60 text-orange-300' : 'text-gray-400'}`}>
          Only not seen
        </button>
        <div className="relative min-w-[180px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Client, GSTIN or project"
            className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] py-2 pl-9 pr-3 text-sm text-white placeholder:text-gray-600 focus:border-orange-500 focus:outline-none" />
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-[#242424] bg-[#151515]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500">
                <th className={th}>Paid on</th><th className={th}>Client</th><th className={th}>Project</th>
                <th className={`${th} text-right`}>In the bank</th><th className={`${th} text-right`}>TDS</th>
                <th className={`${th} text-center`}>In 26AS</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="hover:bg-[#1a1a1a]">
                  <td className={`${td} whitespace-nowrap`}>
                    <span className="block text-xs text-gray-300">{fmtDate(r.paid_on)}</span>
                    <span className="block text-[11px] text-gray-600">{r.quarter}</span>
                  </td>
                  <td className={td}>
                    <span className="block text-white">{r.customer_name}</span>
                    <span className="block font-mono text-[11px] text-gray-500">
                      {r.gstin ? <>PAN {panOf(r.gstin)}</> : <span className="text-amber-400/80">no GSTIN on file</span>}
                    </span>
                  </td>
                  <td className={td}>
                    <span className="font-mono text-xs text-orange-400">{r.project_code}</span>
                    <span className="block max-w-[220px] truncate text-xs text-gray-500">{r.project_title}</span>
                  </td>
                  <td className={`${td} whitespace-nowrap text-right tabular-nums text-gray-400`}>{inr(r.received)}</td>
                  <td className={`${td} whitespace-nowrap text-right font-medium tabular-nums text-white`}>{inr(r.tds)}</td>
                  <td className={`${td} text-center`}>
                    <button
                      onClick={() => void tick(r)} disabled={busy === r.id} aria-pressed={r.seen}
                      title={r.seen ? `Ticked by ${r.seen_name ?? '—'}` : 'Mark as seen in Form 26AS'}
                      className={`inline-grid h-6 w-6 place-items-center rounded-md border text-xs ${
                        r.seen ? 'border-orange-500 bg-orange-500 text-white' : 'border-[#3a3a3a] text-transparent hover:border-orange-500/60'}`}
                    >
                      {busy === r.id ? <Loader2 size={12} className="animate-spin text-gray-400" /> : '✓'}
                    </button>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-500">
                  {loading ? <Loader2 size={18} className="mx-auto animate-spin" /> : 'No TDS in this period.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs text-gray-600">
        TDS is written by Accounts when confirming a payment, or later from the payment itself (Change TDS).
      </p>
    </div>
  )
}

function Fig({ label, value, note, tone = 'text-white' }: { label: string; value: string; note?: string; tone?: string }) {
  return (
    <div className="bg-[#151515] px-5 py-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
      {note && <p className="mt-0.5 text-[11px] text-gray-600">{note}</p>}
    </div>
  )
}