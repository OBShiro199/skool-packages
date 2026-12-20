import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Download, RefreshCw, UserMinus } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useUser } from '../lib/store'
import { toast } from '../components/Toasts'

type Recipient = { email: string; status: string; at: string }
type Group = {
  id: string
  kind: 'broadcast' | 'confirmation'
  name: string
  subject: string
  status: 'sent' | 'scheduled' | 'draft' | 'sending'
  at: string | null
  stats: { total: number; delivered: number; bounced: number; complained: number; other: number }
  recipients: Recipient[]
}
type Report = { generatedAt: string; waitlist: { contacts: number; unsubscribed: number }; membersOnList: string[]; groups: Group[] }

async function call<T>(init?: RequestInit, fresh = false): Promise<T> {
  const r = await fetch(`/api/admin/emails${fresh ? '?fresh=1' : ''}`, { credentials: 'same-origin', headers: { 'content-type': 'application/json' }, ...init })
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(body.message ?? 'Something went wrong. Try again in a moment.')
  return body as T
}

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) : '—'
const n = (x: number) => x.toLocaleString('en-GB')

export default function AdminPage() {
  const user = useUser()
  const [tab, setTab] = useState<'emails' | 'instagram' | 'pdf'>('emails')
  if (!user?.admin) return <Navigate to="/app" replace />
  return (
    <div className="page admin">
      <header className="page-head">
        <span className="label">Admin</span>
        <h1>Admin</h1>
      </header>
      <div className="admin-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'emails'} className={tab === 'emails' ? 'on' : ''} onClick={() => setTab('emails')}>Emails</button>
        <button type="button" role="tab" aria-selected={tab === 'instagram'} className={tab === 'instagram' ? 'on' : ''} onClick={() => setTab('instagram')}>Instagram leads</button>
        <button type="button" role="tab" aria-selected={tab === 'pdf'} className={tab === 'pdf' ? 'on' : ''} onClick={() => setTab('pdf')}>PDF leads</button>
      </div>
      {tab === 'emails' ? <EmailsTab /> : tab === 'instagram' ? <InstagramTab /> : (
        <div className="card admin-empty"><b>PDF leads</b><p className="muted">Coming soon.</p></div>
      )}
    </div>
  )
}

function EmailsTab() {
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)

  const load = (fresh = false) => {
    setLoading(true)
    setError('')
    call<Report>(undefined, fresh).then(setReport, (e: Error) => setError(e.message)).finally(() => setLoading(false))
  }
  useEffect(() => load(), [])

  const removeMembers = async () => {
    setRemoving(true)
    try {
      const r = await call<{ removed: number }>({ method: 'POST' })
      toast(`${n(r.removed)} members taken off the launch emails`)
      load(true)
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setRemoving(false)
    }
  }

  if (error) return <p className="admin-error" role="alert">{error} <button type="button" className="btn btn-sm" onClick={() => load(true)}>Retry</button></p>
  if (!report) return <p className="muted">Loading emails from Resend…</p>

  const sent = report.groups.filter((g) => g.kind === 'broadcast' && g.status === 'sent')
  const totalSent = report.groups.reduce((s, g) => s + g.stats.total, 0)
  const bounced = report.groups.reduce((s, g) => s + g.stats.bounced, 0)

  return (
    <>
      <div className="admin-stats">
        <Stat label="On the waitlist" value={n(report.waitlist.contacts)} />
        <Stat label="Launch emails sent" value={`${sent.length} of ${report.groups.filter((g) => g.kind === 'broadcast').length}`} />
        <Stat label="Emails delivered" value={n(totalSent - bounced)} />
        <Stat label="Bounced" value={n(bounced)} />
        <Stat label="Unsubscribed" value={n(report.waitlist.unsubscribed)} />
      </div>

      {report.membersOnList.length > 0 && (
        <div className="card admin-notice">
          <div>
            <b>{n(report.membersOnList.length)} Vault members are still on the launch emails</b>
            <p className="muted">They've joined, so the "join now" emails don't apply: {report.membersOnList.slice(0, 6).join(', ')}{report.membersOnList.length > 6 ? '…' : ''}</p>
          </div>
          <button type="button" className="btn btn-sm" disabled={removing} onClick={removeMembers}><UserMinus size={14} /> {removing ? 'Removing…' : 'Remove them'}</button>
        </div>
      )}

      <div className="admin-list-head">
        <span className="muted">Updated {when(report.generatedAt)}</span>
        <button type="button" className="btn btn-sm" disabled={loading} onClick={() => load(true)}><RefreshCw size={13} /> {loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>

      <div className="admin-emails">
        {report.groups.map((g) => (
          <EmailRow key={g.id} g={g} open={open === g.id} onToggle={() => setOpen(open === g.id ? null : g.id)} />
        ))}
      </div>
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="card admin-stat"><span className="muted">{label}</span><b className="num">{value}</b></div>
}

function EmailRow({ g, open, onToggle }: { g: Group; open: boolean; onToggle: () => void }) {
  const [q, setQ] = useState('')
  const shown = useMemo(() => g.recipients.filter((r) => r.email.includes(q.trim().toLowerCase())), [g.recipients, q])
  const canOpen = g.recipients.length > 0
  return (
    <div className={`card admin-email ${open ? 'open' : ''}`}>
      <button type="button" className="admin-email-head" onClick={canOpen ? onToggle : undefined} aria-expanded={open} disabled={!canOpen}>
        <span className="admin-email-title">
          <b>{g.name}</b>
          <span className="muted">{g.subject}</span>
        </span>
        <span className={`admin-badge ${g.status}`}>{g.kind === 'confirmation' ? 'on signup' : g.status}</span>
        <span className="admin-when muted">{g.kind === 'confirmation' ? `latest ${when(g.at)}` : when(g.at)}</span>
        <span className="admin-nums num">
          {g.status === 'sent' ? (
            <>
              <span><b>{n(g.stats.total)}</b> sent</span>
              <span><b>{n(g.stats.delivered)}</b> delivered</span>
              <span className={g.stats.bounced ? 'warn' : ''}><b>{n(g.stats.bounced)}</b> bounced</span>
              {g.stats.complained > 0 && <span className="warn"><b>{n(g.stats.complained)}</b> spam</span>}
            </>
          ) : <span className="muted">Not sent yet</span>}
        </span>
        {canOpen && <ChevronDown size={16} className="admin-chev" />}
      </button>
      {open && (
        <div className="admin-recipients">
          <input className="admin-search" placeholder="Search emails" value={q} onChange={(e) => setQ(e.target.value)} />
          <table>
            <thead><tr><th>Email</th><th>Status</th><th>Sent</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.email + r.at}><td>{r.email}</td><td><span className={`admin-status ${r.status}`}>{r.status}</span></td><td className="muted">{when(r.at)}</td></tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="muted">No matches.</p>}
        </div>
      )}
    </div>
  )
}

type IgLead = { email: string; created_at: string; country: string | null; utm_source: string | null; utm_campaign: string | null; requests: number; email_sent_at: string | null; nurture_sent?: number; nurture_stopped_at?: string | null }

function InstagramTab() {
  const [leads, setLeads] = useState<IgLead[] | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [q, setQ] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    fetch('/api/admin/instagram-leads', { credentials: 'same-origin' })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(body.message ?? 'Could not load Instagram leads.')
        setLeads(body.leads)
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }
  useEffect(load, [])

  const stop = (email: string) => {
    if (!confirm(`Stop the mini-course emails to ${email}?`)) return
    fetch('/api/admin/instagram-leads', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(body.message ?? 'Could not stop the emails.')
        setLeads((ls) => ls?.map((l) => (l.email === email ? { ...l, nurture_stopped_at: new Date().toISOString() } : l)) ?? null)
      })
      .catch((e: Error) => alert(e.message))
  }

  const shown = useMemo(() => (leads ?? []).filter((l) => l.email.includes(q.trim().toLowerCase())), [leads, q])

  const download = () => {
    const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = [['email', 'signed_up', 'country', 'utm_source', 'utm_campaign', 'requests', 'email_sent'], ...(leads ?? []).map((l) => [l.email, l.created_at, l.country, l.utm_source, l.utm_campaign, l.requests, l.email_sent_at])]
    const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `instagram-leads-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  if (error) return <p className="admin-error" role="alert">{error} <button type="button" className="btn btn-sm" onClick={load}>Retry</button></p>
  if (!leads) return <p className="muted">Loading Instagram leads…</p>

  const day = 24 * 3600_000
  const since = (ms: number) => leads.filter((l) => Date.now() - Date.parse(l.created_at) < ms).length
  return (
    <>
      <div className="admin-stats">
        <Stat label="Instagram leads" value={n(leads.length)} />
        <Stat label="Last 24 hours" value={n(since(day))} />
        <Stat label="Last 7 days" value={n(since(7 * day))} />
        <Stat label="Playbook emails sent" value={n(leads.filter((l) => l.email_sent_at).length)} />
      </div>
      <div className="admin-list-head">
        <input className="admin-search" placeholder="Search emails" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 0 }} />
        <span style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm" disabled={!leads.length} onClick={download}><Download size={13} /> Download CSV</button>
          <button type="button" className="btn btn-sm" disabled={loading} onClick={load}><RefreshCw size={13} /> {loading ? 'Refreshing…' : 'Refresh'}</button>
        </span>
      </div>
      <div className="card admin-recipients" style={{ borderTop: 0, maxHeight: 'none' }}>
        <table>
          <thead><tr><th>Email</th><th>Signed up</th><th>Country</th><th>Source</th><th>Playbook email</th><th>Mini-course</th></tr></thead>
          <tbody>
            {shown.map((l) => (
              <tr key={l.email}>
                <td>{l.email}{l.requests > 1 && <span className="muted"> · asked {l.requests}×</span>}</td>
                <td className="muted">{when(l.created_at)}</td>
                <td className="muted">{l.country ?? '—'}</td>
                <td className="muted">{[l.utm_source, l.utm_campaign].filter(Boolean).join(' · ') || '—'}</td>
                <td>{l.email_sent_at ? <span className="admin-status delivered">sent</span> : <span className="admin-status bounced">not sent</span>}</td>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>
                  {l.nurture_stopped_at ? (
                    <span className="admin-status bounced">stopped</span>
                  ) : (
                    <>
                      Lesson {l.nurture_sent ?? 0}/15{' '}
                      {(l.nurture_sent ?? 0) < 15 && <button type="button" className="btn btn-sm" onClick={() => stop(l.email)}>Stop</button>}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="muted" style={{ padding: 8 }}>{leads.length ? 'No matches.' : 'No Instagram leads yet.'}</p>}
      </div>
    </>
  )
}
