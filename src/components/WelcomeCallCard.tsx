import { useState } from 'react'
import { motion } from 'motion/react'
import { ArrowUpRight, CalendarDays, Clock } from 'lucide-react'
import { useUser } from '../lib/store'

// Shown on the dashboard until the member has booked their welcome call on the website
// (/welcome). "Later" hides it for this browser session only.
const LATER = 'vault-welcome-call-later'
const SITE = 'https://www.buildsoftwaresolo.com'

export function WelcomeCallCard() {
  const user = useUser()
  const [later, setLater] = useState(() => { try { return sessionStorage.getItem(LATER) === '1' } catch { return false } })
  // unknown (null/undefined) means the site couldn't tell us: don't nag
  if (!user?.welcome || user.welcome.booked || later) return null

  const href = `${SITE}/welcome?h=${encodeURIComponent(user.profile.username)}&n=${encodeURIComponent(user.profile.name)}`
  const answered = user.welcome.answered
  const hide = () => { try { sessionStorage.setItem(LATER, '1') } catch { /* private mode */ } setLater(true) }

  return (
    <motion.section className="card welcome-call" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="welcome-call-icon" aria-hidden><CalendarDays size={20} strokeWidth={1.75} /></div>
      <div className="welcome-call-body">
        <span className="label" style={{ color: 'var(--signal)' }}>Before you start</span>
        <h2>Book your welcome call</h2>
        <p className="muted">
          {answered
            ? 'You answered the questions. Now pick a time, and we’ll plan your first steps together.'
            : '15 minutes with Olly to plan your first steps and get you to your first paying customers.'}
        </p>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
          <a href={href} target="_blank" rel="noopener" className="btn btn-primary">Book my call <ArrowUpRight size={15} /></a>
          <button type="button" className="btn btn-ghost" onClick={hide}>Later</button>
          <span className="muted welcome-call-meta"><Clock size={13} /> 15 min · Private Community - $10K MRR SaaS</span>
        </div>
      </div>
    </motion.section>
  )
}
