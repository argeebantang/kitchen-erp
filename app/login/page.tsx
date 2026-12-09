import { config } from '@/lib/config'
import { DEMO_ADMIN_EMAIL } from '@/lib/demo'
import LoginForm, { type QuickLogin } from './LoginForm'

// Rendered per request so DEMO_PASSWORD is read on the server at run time:
// the Docker image is built with placeholder settings (Dockerfile).
export const dynamic = 'force-dynamic'

// The seeded accounts (prisma/seed.ts). Passwords: prisma/seed-passwords.ts.
const ADMIN = { email: 'admin@kitchen.com', label: 'Admin' }
// Every admin page, but AI Settings and Email are view only (lib/demo.ts).
const DEMO_ADMIN = { email: DEMO_ADMIN_EMAIL, label: 'Admin' }
const DEMO_USERS = [
  { email: 'procurement@kitchen.com', label: 'Procurement Manager' },
  { email: 'production@kitchen.com',  label: 'Production Manager' },
  { email: 'branch@kitchen.com',      label: 'Branch Manager' },
  { email: 'viewer@kitchen.com',      label: 'Viewer' },
  { email: 'accounting@kitchen.com',  label: 'Accounting' },
]

function quickLogin(): QuickLogin | null {
  // Development: every seeded account, Admin included, with password123.
  if (config.nodeEnv === 'development') {
    return {
      title:    'Dev quick login (seeded accounts)',
      password: 'password123',
      users:    [ADMIN, { ...DEMO_ADMIN, label: 'Admin (demo)' }, ...DEMO_USERS],
    }
  }
  // The public demo: every role, Admin as the demo admin. admin@kitchen.com's
  // password stays private.
  if (config.demoPassword) {
    return {
      title:    'Demo: sign in as any role',
      password: config.demoPassword,
      users:    [DEMO_ADMIN, ...DEMO_USERS],
      hint:     `To type it yourself: any of the emails demo-admin@, procurement@, production@, branch@, viewer@ or accounting@kitchen.com, password ${config.demoPassword}. The demo admin sees AI Settings and Email but cannot change them.`,
    }
  }
  return null
}

export default function LoginPage() {
  return <LoginForm quickLogin={quickLogin()} />
}
