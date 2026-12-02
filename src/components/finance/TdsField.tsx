import { TDS_RATES, tdsFromReceived } from './financeUtils'

/*
  "TDS cut by the client" — one box, and the usual rates as quick fills.

  The client sends price + GST − TDS, and the TDS is a % of the price
  without GST. From what reached the bank and the project's GST, each
  rate button works the TDS out; the box can always be typed over,
  because the client decides what they cut, not us.
*/
export default function TdsField({
  value, onChange, received, gstPercent, compact = false,
}: {
  value: string
  onChange: (v: string) => void
  received: number
  gstPercent: number
  compact?: boolean
}) {
  return (
    <div>
      {!compact && <label className="mb-1.5 block text-xs text-gray-500">TDS cut by the client (₹)</label>}
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="number" min={0} step="0.01" value={value}
          onChange={(e) => onChange(e.target.value)}
          onWheel={(e) => e.currentTarget.blur()}
          placeholder="0"
          aria-label="TDS cut by the client"
          className="w-28 rounded-md border border-[#2a2a2a] bg-[#1a1a1a] px-2.5 py-1.5 text-sm tabular-nums text-white focus:border-orange-500 focus:outline-none"
        />
        {received > 0 && TDS_RATES.map((r) => (
          <button
            key={r} type="button"
            onClick={() => onChange(String(tdsFromReceived(received, gstPercent, r)))}
            className="rounded-md border border-[#2a2a2a] px-2 py-1 text-xs text-gray-400 hover:border-orange-500/50 hover:text-orange-300"
          >
            {r}%
          </button>
        ))}
        {value !== '' && Number(value) > 0 && (
          <button type="button" onClick={() => onChange('')} className="text-xs text-gray-500 hover:text-white">None</button>
        )}
      </div>
      {!compact && (
        <p className="mt-1 text-[11px] text-gray-600">
          Only if the client cut it. Counts towards the bill, not as money in the bank.
        </p>
      )}
    </div>
  )
}