'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { requestJson } from '@/lib/http'
import { safeNextPath } from '@/lib/safe-next'

/** One-click logins for seeded accounts; page.tsx decides whether there are any. */
export type QuickLogin = {
  title:    string
  password: string
  hint?:    string
  users:    { email: string; label: string }[]
}

export default function LoginForm({ quickLogin }: { quickLogin: QuickLogin | null }) {
  const router = useRouter()
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  async function handleLogin(overrides?: { email: string; password: string }) {
    setLoading(true)
    setError('')

    const result = await requestJson('/api/auth/login', {
      body:   overrides ?? { email, password },
      fields: { email: 'Email', password: 'Password' },
    })

    if (!result.ok) {
      setError(result.error)
      setLoading(false)
      return
    }

    // Back to the page that sent them here (a scanned label, an emailed link),
    // if it is one of ours. Read at submit, not with useSearchParams, which
    // would need a Suspense boundary around this whole page.
    router.push(safeNextPath(new URLSearchParams(window.location.search).get('next')) ?? '/dashboard')
  }

  function handleQuickLogin(quickEmail: string, quickPassword: string) {
    setEmail(quickEmail)
    setPassword(quickPassword)
    handleLogin({ email: quickEmail, password: quickPassword })
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-gray-50">
      <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-200 w-full max-w-sm">

        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 bg-orange-500 rounded-xl flex items-center justify-center">
            <span className="text-white font-bold">K</span>
          </div>
          <div>
            <p className="font-bold text-gray-800">KitchenERP</p>
            <p className="text-xs text-gray-400">Production & Inventory</p>
          </div>
        </div>

        <h1 className="text-xl font-bold text-gray-800 mb-1">Welcome back</h1>
        <p className="text-sm text-gray-400 mb-6">Sign in to your account</p>

        {error && (
          <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm border border-red-100">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full border border-gray-200 bg-white rounded-lg px-3 py-2 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-400"
              placeholder="you@kitchen.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
              className="w-full border border-gray-200 bg-white rounded-lg px-3 py-2 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-400"
              placeholder="••••••••"
            />
          </div>

          <button
            onClick={() => handleLogin()}
            disabled={loading}
            className="w-full bg-orange-500 text-white py-2.5 rounded-lg font-medium hover:bg-orange-600 disabled:opacity-50 transition-colors text-sm"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </div>

        {quickLogin && (
          <div className="mt-6 pt-6 border-t border-gray-100">
            <p className="text-xs font-medium text-gray-400 mb-2">
              {quickLogin.title}
            </p>
            <div className="flex flex-wrap gap-2">
              {quickLogin.users.map(u => (
                <button
                  key={u.email}
                  type="button"
                  onClick={() => handleQuickLogin(u.email, quickLogin.password)}
                  disabled={loading}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors"
                >
                  {u.label}
                </button>
              ))}
            </div>
            {quickLogin.hint && (
              <p className="mt-3 text-xs text-gray-400">{quickLogin.hint}</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
