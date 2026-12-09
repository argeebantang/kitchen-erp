/**
 * The public demo's Admin login (2026-12-09). The live /login page offers it
 * so visitors can see every admin page, but it may not change the ones that
 * reach the owner's paid accounts or personal address: AI Settings (a real
 * Claude call on the owner's key) and Admin → Email (real email through the
 * owner's Resend account). admin@kitchen.com stays the owner's, private.
 *
 * EDGE-SAFE: middleware.ts imports this, so no Prisma, bcrypt or Node APIs.
 */

export const DEMO_ADMIN_EMAIL = 'demo-admin@kitchen.com'

/**
 * Requests the demo admin may not make, any write method. The register
 * endpoint is here because an admin may create users of any role: the demo
 * admin could otherwise make itself a second, unrestricted admin.
 */
export const DEMO_ADMIN_BLOCKED_PATHS = ['/api/ai/test', '/api/email', '/api/auth/register']

export const DEMO_ADMIN_REFUSAL = 'The demo admin can look at this page but not change it.'

export function isDemoAdmin(email: string | null | undefined): boolean {
  return email === DEMO_ADMIN_EMAIL
}

const EMAIL_PATTERN = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g

/**
 * Hides the name part of every email address in a text: someone@gmail.com →
 * s•••@gmail.com. For what the demo admin is shown on Admin → Email, where
 * the owner's own address is a recipient and appears in Resend's errors.
 */
export function maskEmails(text: string): string {
  return text.replace(EMAIL_PATTERN, (_match, first: string, domain: string) => `${first}•••@${domain}`)
}
