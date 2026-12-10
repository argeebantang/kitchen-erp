'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Field, inputClass, primaryButtonClass, RequiredMark, secondaryButtonClass } from '@/components/ui/form'
import { addDays, shortDateLabel } from '@/lib/dates'
import { formatPeso, trimDecimal } from '@/lib/format'
import type { PurchaseOrderLineDto, SupplierQuoteDto } from '@/services/purchase-order.service'

/**
 * A DRAFT purchase order, for procurement (redesigned 2026-12-10): choose the
 * supplier by comparing what each would charge, set the delivery date, and
 * save or submit from one place.
 *
 * The supplier list is the server's quotes (PurchaseOrderService.supplierQuotes),
 * priced by the same rule Save uses, so the lines preview the chosen supplier
 * before anything is saved. Submit saves first: the order goes to accounting
 * at today's prices for the supplier on screen, never at a stale saved figure.
 *
 * Quantities are absent on purpose — they were approved on the purchase request,
 * and letting procurement change them here would make that approval meaningless.
 * Unit costs are absent too: the server re-prices every line from ItemPrice for
 * the chosen supplier, and a manual override would need a column recording which
 * lines a human set, which does not exist yet.
 */
export function PurchaseOrderForm({
  purchaseOrderId,
  lines,
  quotes,
  savedTotal,
  today,
  currentSupplierId,
  currentExpectedDelivery,
  currentNotes,
}: {
  purchaseOrderId: string
  lines: PurchaseOrderLineDto[]
  /** Cheapest total first. */
  quotes: SupplierQuoteDto[]
  /** The order's total as last saved; shown until a supplier is chosen. */
  savedTotal: string
  /** The business day (lib/dates.ts), the earliest expected delivery. */
  today: string
  currentSupplierId: string | null
  currentExpectedDelivery: string
  currentNotes: string
}) {
  const [supplierId, setSupplierId] = useState(currentSupplierId ?? '')
  const [expectedDelivery, setExpectedDelivery] = useState(currentExpectedDelivery)
  const [notes, setNotes] = useState(currentNotes)
  const router = useRouter()
  const [busy, setBusy]   = useState<'save' | 'submit' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const quote    = quotes.find(candidate => candidate.supplierId === supplierId)
  const total    = quote?.total ?? savedTotal
  const leadDate = quote?.leadTime ? addDays(today, quote.leadTime.days) : null
  const dirty    = supplierId !== (currentSupplierId ?? '')
    || expectedDelivery !== currentExpectedDelivery
    || notes.trim() !== currentNotes.trim()

  async function save(): Promise<boolean> {
    const response = await fetch(`/api/purchase-orders/${purchaseOrderId}`, {
      method:  'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        // Empty strings become null — an untouched date field and a cleared
        // one mean the same thing to the server, and '' is not a date.
        supplierId:       supplierId || null,
        expectedDelivery: expectedDelivery || null,
        notes:            notes.trim() || null,
      }),
    })
    if (response.ok) return true
    const body = await response.json().catch(() => null)
    setError(body?.error ?? `Request failed (${response.status})`)
    return false
  }

  async function run(action: 'save' | 'submit') {
    setBusy(action)
    setError(null)
    try {
      if (!(await save())) return
      if (action === 'submit') {
        const response = await fetch(`/api/purchase-orders/${purchaseOrderId}/submit`, { method: 'POST' })
        if (!response.ok) {
          const body = await response.json().catch(() => null)
          // The save went through, so the page behind the error is current.
          setError(body?.error ?? `Request failed (${response.status})`)
          router.refresh()
          return
        }
      }
      // Re-runs the Server Component: saved figures, or the submitted order.
      router.refresh()
    } catch {
      setError('Could not reach the server')
    } finally {
      setBusy(null)
    }
  }

  const sourcing = (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 xl:col-start-2 xl:row-start-1">
      <div>
        <p className="mb-1 text-sm font-medium text-gray-700">Supplier<RequiredMark /></p>
        <p className="mb-2 text-xs text-gray-400">What each would charge for these lines today, lowest first.</p>
        <div className="space-y-2" role="radiogroup" aria-label="Supplier">
          {quotes.map((option, index) => {
            const selected = option.supplierId === supplierId
            const partial  = option.quotedLines < lines.length
            return (
              <button
                key={option.supplierId}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setSupplierId(option.supplierId)}
                className={`block w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                  selected ? 'border-orange-500 bg-orange-50' : 'border-gray-200 bg-white hover:bg-gray-50'
                }`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`text-sm font-medium ${selected ? 'text-orange-800' : 'text-gray-800'}`}>
                    {option.supplierName}
                    {index === 0 && quotes.length > 1 && (
                      <span className="ml-1.5 rounded bg-green-50 px-1.5 py-0.5 text-xs font-medium text-green-700">Lowest</span>
                    )}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-gray-800">{formatPeso(option.total)}</span>
                </span>
                <span className="mt-0.5 block text-xs text-gray-500">
                  <span className={partial ? 'text-amber-700' : undefined}>
                    {option.quotedLines === 0
                      ? 'No quotes for these items: reference prices'
                      : partial
                        ? `Quotes ${option.quotedLines} of ${lines.length} items; the rest at reference price`
                        : `Quotes all ${lines.length} ${lines.length === 1 ? 'item' : 'items'}`}
                  </span>
                  {option.leadTime && (
                    <> · {option.leadTime.source === 'measured' ? 'usually delivers in' : 'promises'} {option.leadTime.days} {option.leadTime.days === 1 ? 'day' : 'days'}</>
                  )}
                </span>
              </button>
            )
          })}
          {quotes.length === 0 && (
            <p className="text-sm text-amber-700">No active suppliers. An admin adds them in Master Data → Suppliers.</p>
          )}
        </div>
      </div>

      <Field label="Expected delivery">
        <input
          type="date"
          value={expectedDelivery}
          min={today}
          onChange={event => setExpectedDelivery(event.target.value)}
          className={inputClass}
        />
        {quote && leadDate && expectedDelivery !== leadDate && (
          <button
            type="button"
            onClick={() => setExpectedDelivery(leadDate)}
            className="mt-1 text-xs font-medium text-orange-600 hover:text-orange-700"
          >
            Use {shortDateLabel(leadDate)} ({quote.leadTime?.days} {quote.leadTime?.days === 1 ? 'day' : 'days'} from today)
          </button>
        )}
      </Field>

      <Field label="Notes for the supplier">
        <textarea
          rows={2}
          value={notes}
          onChange={event => setNotes(event.target.value)}
          placeholder="Delivery instructions, reference numbers…"
          className={inputClass}
        />
      </Field>
    </section>
  )

  return (
    // Same frame as the new purchase request: lines on the left; sourcing,
    // then the summary with the buttons, on the right from xl. Narrower, the
    // DOM order: choose the supplier, see the lines, then save or submit.
    <form
      onSubmit={event => { event.preventDefault(); run('save') }}
      className="mb-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_1fr]"
    >
      {sourcing}

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white xl:col-start-1 xl:row-span-2 xl:row-start-1">
        <div className="border-b border-gray-200 px-4 py-3">
          <h2 className="text-base font-semibold text-gray-800">Lines</h2>
          <p className="text-xs text-gray-400">
            {quote
              ? `Priced for ${quote.supplierName}. Quantities are the approved request's.`
              : 'Choose a supplier to price the lines. Quantities are the approved request\'s.'}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-100 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-2 font-medium">Material</th>
                <th className="px-4 py-2 text-right font-medium">Quantity</th>
                <th className="px-4 py-2 text-right font-medium">Unit cost</th>
                <th className="px-4 py-2 text-right font-medium">Line total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {lines.map(line => {
                const priced = quote?.lines[line.id]
                return (
                  <tr key={line.id}>
                    <td className="px-4 py-3">
                      <p className="text-gray-700">{line.materialName}</p>
                      <p className="font-mono text-xs text-gray-400">{line.materialCode}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-gray-700">
                      {trimDecimal(line.quantity)} <span className="text-gray-400">{line.unitAbbreviation}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-gray-700">
                      {formatPeso(priced?.unitCost ?? line.unitCost)}
                      {priced && !priced.quoted && <span className="block text-xs text-amber-700">reference price</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-gray-800">
                      {formatPeso(priced?.totalCost ?? line.totalCost)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 xl:sticky xl:top-4 xl:col-start-2 xl:row-start-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-gray-500">
            {quote ? 'Order total' : 'Estimated total'}
            <span className="block text-xs text-gray-400">{lines.length} {lines.length === 1 ? 'line' : 'lines'}</span>
          </span>
          <span className="text-xl font-semibold tabular-nums text-gray-800">{formatPeso(total)}</span>
        </div>
        {dirty && <p className="text-xs text-amber-700">Unsaved changes.</p>}

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        )}

        <div className="grid grid-cols-[1fr_auto] gap-3 xl:grid-cols-1">
          <button
            type="button"
            onClick={() => run('submit')}
            disabled={busy !== null || !supplierId}
            className={primaryButtonClass}
          >
            {busy === 'submit' ? 'Submitting…' : 'Submit for approval'}
          </button>
          <button type="submit" disabled={busy !== null || !dirty} className={`${secondaryButtonClass} disabled:opacity-50`}>
            {busy === 'save' ? 'Saving…' : 'Save draft'}
          </button>
        </div>
        <p className="text-xs text-gray-400">
          {supplierId
            ? 'Submitting saves first, then sends it to accounting. It cannot be edited after.'
            : 'Choose a supplier to submit.'}
        </p>
      </section>
    </form>
  )
}
