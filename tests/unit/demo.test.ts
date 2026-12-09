import { describe, expect, it } from 'vitest'
import { DEMO_ADMIN_EMAIL, isDemoAdmin, maskEmails } from '@/lib/demo'

describe('isDemoAdmin', () => {
  it('is the demo admin login only', () => {
    expect(isDemoAdmin(DEMO_ADMIN_EMAIL)).toBe(true)
    expect(isDemoAdmin('admin@kitchen.com')).toBe(false)
    expect(isDemoAdmin(null)).toBe(false)
    expect(isDemoAdmin(undefined)).toBe(false)
  })
})

describe('maskEmails', () => {
  it('keeps the first letter and the domain', () => {
    expect(maskEmails('someone.name+tag@gmail.com')).toBe('s•••@gmail.com')
  })

  it('masks every address inside a longer text, such as a Resend error', () => {
    expect(maskEmails('Resend refused it: You can only send testing emails to your own email address (owner@example.com). Not to x@y.org'))
      .toBe('Resend refused it: You can only send testing emails to your own email address (o•••@example.com). Not to x•••@y.org')
  })

  it('leaves text without an address alone', () => {
    expect(maskEmails('Email is not set up (RESEND_API_KEY)')).toBe('Email is not set up (RESEND_API_KEY)')
  })
})
