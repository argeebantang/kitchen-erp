import { Eye } from 'lucide-react'

/**
 * The note on an admin page the public demo's Admin may look at but not
 * change (lib/demo.ts). The buttons are disabled too; middleware is what
 * actually refuses the change.
 */
export function ViewOnlyNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
      <Eye size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
