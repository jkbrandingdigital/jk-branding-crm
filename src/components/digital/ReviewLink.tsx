import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, Link2, MessageCircle, RefreshCw } from 'lucide-react'
import { fullLink, waLink, type WorkspaceDetail } from '../../lib/digital'
import { postsApi, reviewMessage } from '../../lib/digitalPosts'
import { ErrorLine, Modal } from './ui'

/*
  The client's review link: one per client, it stays the same. Posts the
  team sends to the client show up on it; the client never logs in.
  "Make a new link" stops the old one (if it went to the wrong person).
*/
export function ReviewLinkButton({ ws, compact = false }: { ws: WorkspaceDetail; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  if (!ws.rights.create) return null
  return (
    <>
      <button onClick={() => setOpen(true)}
        className={`flex items-center gap-2 rounded-lg border border-[#2a2a2a] text-sm text-gray-200 hover:bg-[#1f1f1f] ${compact ? 'px-2.5 py-1.5' : 'px-3 py-2'}`}>
        <Link2 size={15} /> Client review link
      </button>
      {open && <ReviewLinkModal ws={ws} onClose={() => setOpen(false)} />}
    </>
  )
}

export function ReviewLinkModal({ ws, onClose }: { ws: WorkspaceDetail; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState(false)

  async function load(fresh: boolean) {
    setBusy(true)
    setError(null)
    try {
      const r = await postsApi.reviewLink(ws.id, fresh)
      setUrl(fullLink(r.path))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      setAsked(false)
    }
  }
  useEffect(() => { void load(false) }, [ws.id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function copy() {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* the link is on screen to copy by hand */ }
  }

  const phone = ws.customer.whatsapp || ws.customer.phone
  return (
    <Modal title="Client review link" sub={ws.customer.company_name} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-gray-400">
          The client opens this, types their name, and sees only the posts you sent them. They can comment, approve or ask
          for changes. No login. The link stays the same — send it once.
        </p>
        <ErrorLine text={error} />
        <div className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2">
          <span className="min-w-0 flex-1 truncate font-mono text-xs text-gray-300">{url ?? 'Getting the link…'}</span>
          <button onClick={copy} disabled={!url} className="flex items-center gap-1 text-xs text-orange-400 hover:text-orange-300 disabled:opacity-40">
            {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {url && (
            <a href={waLink(phone, reviewMessage(ws.customer.contact_person, url))} target="_blank" rel="noreferrer"
              className="flex items-center gap-2 rounded-lg bg-[#25d366] px-4 py-2 text-sm font-semibold text-black hover:brightness-110">
              <MessageCircle size={15} /> Send on WhatsApp
            </a>
          )}
          {url && (
            <a href={url} target="_blank" rel="noreferrer"
              className="flex items-center gap-2 rounded-lg border border-[#2a2a2a] px-4 py-2 text-sm text-gray-200 hover:bg-[#1f1f1f]">
              <ExternalLink size={15} /> Open as client
            </a>
          )}
        </div>
        {!phone && <p className="text-[11px] text-gray-500">No phone saved for this customer — WhatsApp will ask who to send it to.</p>}
        <div className="border-t border-[#222] pt-3">
          {asked ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="text-amber-300">The old link will stop working.</span>
              <button onClick={() => load(true)} disabled={busy} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500">
                Yes, make a new one
              </button>
              <button onClick={() => setAsked(false)} className="text-xs text-gray-400 hover:text-white">Keep it</button>
            </div>
          ) : (
            <button onClick={() => setAsked(true)} className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-white">
              <RefreshCw size={12} /> Make a new link (sent to the wrong person?)
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}