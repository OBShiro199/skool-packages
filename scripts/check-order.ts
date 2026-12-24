// Fails the build if any build step uses something a later phase introduces, e.g. a Frontend step
// that runs SQL before the Backend phase has created the database. Run: npm run check:order
import { APPS } from '../src/content/apps'
import { buildPhases } from '../src/content/phases'

// What each phase introduces, and the patterns that mean a step is USING it (not just mentioning it).
const INTRODUCED: { phase: string; what: string; re: RegExp; skipIn?: string[] }[] = [
  { phase: 'backend', what: 'the Supabase database', re: /supabase\.(rpc|from|channel|storage)\(|SQL Editor|supabase\/(migrations|seed)|\bseed[-_][a-z-]*\.sql/i },
  { phase: 'backend', what: 'Supabase auth', re: /supabase\.auth\.(getClaims|getUser|signUp|signInWith|signOut)/ },
  { phase: 'backend', what: 'edge functions', re: /functions\.invoke\(|supabase functions (deploy|serve)|supabase secrets set/i },
  { phase: 'backend', what: 'Realtime', re: /\bRealtime\b/ },
  // Your own subscription billing. (Apps built on Stripe Connect set up their own Connect keys in Backend.)
  { phase: 'payments', what: 'Stripe billing', re: /stripe\.(billingPortal|subscriptions)|stripe listen|stripe trigger|4242 4242|\/api\/stripe\/(checkout|portal|webhook)/i, skipIn: ['backend'] },
  { phase: 'deploy', what: 'Vercel', re: /npx vercel|vercel env (add|pull)|vercel --prod/i },
]

// Steps that may name later tools on purpose (planning, rules files, account sign-ups).
const ALLOW = new Set(['setup-claude-md', 'setup-mcp-later', 'fnd-accounts', 'fnd-build-prd', 'fnd-feed-build-prd', 'fnd-design-prd', 'fnd-feed-design-prd'])

let problems = 0
for (const app of APPS) {
  const phases = buildPhases(app)
  const order = phases.map((p) => p.id)
  phases.forEach((phase, pi) => {
    for (const task of phase.tasks) {
      if (ALLOW.has(task.id)) continue
      const text = JSON.stringify(task)
      for (const rule of INTRODUCED) {
        const at = order.indexOf(rule.phase)
        if (at < 0 || at <= pi || rule.skipIn?.includes(phase.id)) continue
        const m = text.match(rule.re)
        if (m) {
          problems++
          console.error(`${app.slug} · ${phase.label} · "${task.title}" uses ${rule.what} ("${m[0]}"), which arrives in ${phases[at].label}`)
        }
      }
    }
  })
}
if (problems) {
  console.error(`\n${problems} step(s) use something before the phase that sets it up.`)
  process.exit(1)
}
console.log(`Build order OK: ${APPS.length} apps, no step uses anything before it is set up.`)
