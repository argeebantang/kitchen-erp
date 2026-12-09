/**
 * Passwords for the seeded logins: prisma/seed.ts and the history in
 * prisma/history. On a developer machine both default to password123, which
 * the dev quick-login on /login expects. In production they must come from the
 * environment, because the live demo is on the public internet:
 *
 *   DEMO_PASSWORD        every seeded user except admin@kitchen.com, the demo
 *                        admin included. The live /login page shows it, so
 *                        visitors can try any role (lib/demo.ts).
 *   SEED_ADMIN_PASSWORD  admin@kitchen.com only. Private: Admin can change
 *                        master data and settings for everyone.
 */
const DEV_DEFAULT = 'password123'

function fromEnv(key: 'DEMO_PASSWORD' | 'SEED_ADMIN_PASSWORD'): string {
  const value = process.env[key]
  if (process.env.NODE_ENV !== 'production') return value || DEV_DEFAULT

  if (!value) throw new Error(`${key} must be set to seed a production database (prisma/seed-passwords.ts)`)
  if (value === DEV_DEFAULT) throw new Error(`${key} must not be the development password on a production database`)
  return value
}

export const demoPassword  = () => fromEnv('DEMO_PASSWORD')
export const adminPassword = () => fromEnv('SEED_ADMIN_PASSWORD')
