'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import type { MaterialDto } from '@/services/material.service'
import {
  Field,
  inputClass,
  primaryButtonClass,
  RequiredMark,
  secondaryButtonClass,
} from '@/components/ui/form'
import { formatPeso, formatQuantity } from '@/lib/format'

type Line = {
  key: string
  materialId: string
  quantity: string
}

// A plain counter, not crypto.randomUUID(): this component also renders on the
// server for the initial HTML, and a random key would differ between the server
// and browser renders — React reports that as a hydration mismatch.
let nextKey = 0

function emptyLine(): Line {
  return { key: String(nextKey++), materialId: '', quantity: '' }
}

// The API's shape (PositiveDecimalString); above zero is the service's rule.
const QUANTITY = /^\d+(\.\d+)?$/

/**
 * The line grid from md up: material, price, on hand, quantity, estimate,
 * remove. Header and rows share it so the columns line up. A literal, so
 * Tailwind sees the class.
 */
const COLUMNS = 'md:grid-cols-[minmax(0,1fr)_7rem_8rem_9rem_7rem_2rem]'

function quantityError(quantity: string): string | null {
  const value = quantity.trim()
  if (value === '') return null
  if (!QUANTITY.test(value)) return 'A number, e.g. 12.5'
  if (Number(value) <= 0) return 'More than 0'
  return null
}

/** Starting values, e.g. a production order's shortfall. Every field stays editable. */
export type PurchaseRequestFormInitial = {
  /** The kitchen it is for; '' to make the requester choose. */
  deliverToId: string
  neededBy: string
  notes: string
  lines: { materialId: string; quantity: string }[]
}

/**
 * A new purchase request (redesigned 2026-12-10). The lines are the main
 * part: one header row on a wide screen, a card per line on a phone. Under a
 * chosen material: its reference price and what the chosen kitchen holds
 * against its reorder point, so the quantity is decided here and not on
 * another tab. A material already on a line is greyed out in the others (the
 * service refuses the same material twice). Saved as a DRAFT; the next page
 * is that draft, where it is submitted.
 */
export function PurchaseRequestForm({
  materials, kitchens, onHand, today, initial,
}: {
  materials: MaterialDto[]
  /** Active central kitchens — where a purchase can be delivered (Week 10 Task 4). */
  kitchens: { id: string; name: string }[]
  /** kitchenId → materialId → on hand; absent means none. InventoryService.onHandAtKitchens. */
  onHand: Record<string, Record<string, string>>
  /** The business day (lib/dates.ts), the earliest "Needed by". */
  today: string
  initial?: PurchaseRequestFormInitial
}) {
  // With one kitchen there is nothing to choose; with several, the requester must say which.
  const [deliverToId, setDeliverToId] = useState(initial?.deliverToId || (kitchens.length === 1 ? kitchens[0].id : ''))
  const [neededBy, setNeededBy] = useState(initial?.neededBy ?? '')
  const [notes, setNotes]       = useState(initial?.notes ?? '')
  const [lines, setLines]       = useState<Line[]>(() =>
    initial && initial.lines.length > 0
      ? initial.lines.map(line => ({ ...emptyLine(), materialId: line.materialId, quantity: line.quantity }))
      : [emptyLine()],
  )

  const router = useRouter()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError]           = useState<string | null>(null)

  const materialById = new Map(materials.map(material => [material.id, material]))
  const kitchen      = kitchens.find(candidate => candidate.id === deliverToId)

  // The picker grouped by category, names A–Z within each.
  const groups = new Map<string, MaterialDto[]>()
  for (const material of [...materials].sort((a, b) => a.categoryName.localeCompare(b.categoryName) || a.name.localeCompare(b.name))) {
    groups.set(material.categoryName, [...(groups.get(material.categoryName) ?? []), material])
  }

  function updateLine(key: string, patch: Partial<Line>) {
    setLines(current => current.map(line => (line.key === key ? { ...line, ...patch } : line)))
  }

  // Display-only figures: Number() is acceptable here and nowhere else — the
  // authoritative cost is recalculated server-side in Decimal, and the stock
  // comparison only colours a hint. See the note in lib/format.ts.
  function lineTotal(line: Line): number | null {
    const price = materialById.get(line.materialId)?.currentPrice
    if (!price || !line.quantity || quantityError(line.quantity)) return null
    return Number(price) * Number(line.quantity)
  }

  const chosen         = lines.filter(line => line.materialId)
  const estimatedTotal = lines.reduce((sum, line) => sum + (lineTotal(line) ?? 0), 0)
  const unpriced       = chosen.filter(line => !materialById.get(line.materialId)?.currentPrice).length

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    // Only complete lines are sent. requestedById is deliberately absent — the
    // server takes it from the x-user-id header middleware injected, so nobody
    // can raise a request in someone else's name by editing the payload.
    const filled     = lines.filter(line => line.materialId || line.quantity)
    const incomplete = filled.filter(line => !line.materialId || !line.quantity)

    if (!deliverToId) return setError('Choose the kitchen the materials are for.')
    if (filled.length === 0) return setError('Add at least one material.')
    if (incomplete.length > 0) return setError('Every line needs both a material and a quantity. Remove any line you do not want.')
    if (filled.some(line => quantityError(line.quantity))) return setError('Fix the quantities marked in red.')

    const payload = {
      deliverToId,
      neededBy: neededBy || null,
      notes:    notes || null,
      items: filled.map(line => ({ materialId: line.materialId, quantity: line.quantity.trim() })),
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/purchase-requests', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(payload),
      })

      const body = await response.json().catch(() => null)

      if (!response.ok) {
        setError(body?.error ?? `Request failed (${response.status})`)
        return
      }

      // Straight to the new draft: submitting it for approval is the next step.
      // refresh() so the list behind it shows the new row too.
      router.push(`/procurement/requests/${body.purchaseRequest.id}`)
      router.refresh()
    } catch {
      setError('Could not reach the server')
    } finally {
      setSubmitting(false)
    }
  }

  const details = (
    <section className="grid gap-4 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-2 xl:col-start-2 xl:row-start-1 xl:grid-cols-1">
      <Field label="Deliver to" required>
        <select value={deliverToId} onChange={event => setDeliverToId(event.target.value)} className={inputClass}>
          <option value="">Choose a kitchen…</option>
          {kitchens.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      </Field>
      <Field label="Needed by">
        <input
          type="date"
          value={neededBy}
          min={today}
          onChange={event => setNeededBy(event.target.value)}
          className={inputClass}
        />
      </Field>
      <div className="sm:col-span-2 xl:col-span-1">
        <Field label="Notes">
          <textarea
            rows={2}
            value={notes}
            onChange={event => setNotes(event.target.value)}
            placeholder="What is this for? e.g. weekend catering order"
            className={inputClass}
          />
        </Field>
      </div>
    </section>
  )

  return (
    // xl: the materials on the left; details, then the summary with Save, in a
    // column on the right that stays in view. Narrower: details, materials,
    // summary, one under the other — the DOM order, so the kitchen (which the
    // stock figures depend on) is chosen first.
    <form onSubmit={handleSubmit} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:grid-rows-[auto_1fr]">
      {details}

      <section className="rounded-xl border border-gray-200 bg-white xl:col-start-1 xl:row-span-2 xl:row-start-1">
        <div className="border-b border-gray-200 px-4 py-3">
          <h2 className="text-base font-semibold text-gray-800">Materials</h2>
          <p className="text-xs text-gray-400">
            Costs are estimates from today&apos;s reference price.{' '}
            {kitchen ? `On hand is ${kitchen.name}'s stock.` : 'Choose a kitchen to see its stock.'}
          </p>
        </div>

        {/* Column headings once, from md up; below that each line is a card and the price and stock go under the material. */}
        <div className={`hidden gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs font-medium uppercase tracking-wide text-gray-500 md:grid ${COLUMNS}`}>
          <span>Material<RequiredMark /></span>
          <span className="text-right">Price</span>
          <span className="text-right">On hand</span>
          <span>Quantity<RequiredMark /></span>
          <span className="text-right">Estimate</span>
          <span className="sr-only">Remove</span>
        </div>

        <ul className="divide-y divide-gray-100">
          {lines.map((line, index) => {
            const material  = materialById.get(line.materialId)
            const total     = lineTotal(line)
            const qtyError  = quantityError(line.quantity)
            const elsewhere = new Set(lines.filter(other => other.key !== line.key).map(other => other.materialId))
            const held      = material && kitchen ? onHand[kitchen.id]?.[material.id] ?? '0' : null
            const low       = material && held !== null && Number(held) < Number(material.reorderPoint)
            const reorderAt = material && Number(material.reorderPoint) > 0 ? formatQuantity(material.reorderPoint) : null

            return (
              <li
                key={line.key}
                className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-x-3 gap-y-2 px-4 py-3 ${COLUMNS}`}
              >
                <div className="col-span-3 md:col-span-1">
                  <select
                    value={line.materialId}
                    onChange={event => updateLine(line.key, { materialId: event.target.value })}
                    className={inputClass}
                    aria-label={`Material, line ${index + 1}`}
                  >
                    <option value="">Choose a material…</option>
                    {[...groups].map(([category, options]) => (
                      <optgroup key={category} label={category}>
                        {options.map(option => (
                          <option key={option.id} value={option.id} disabled={elsewhere.has(option.id)}>
                            {option.name} ({option.code}){elsewhere.has(option.id) ? ' — already added' : ''}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {material && (
                    <p className="mt-1 text-xs text-gray-500 md:hidden">
                      {material.currentPrice
                        ? <>{formatPeso(material.currentPrice)} / {material.unitAbbreviation}</>
                        : <span className="text-amber-700">No reference price yet</span>}
                      {held !== null && (
                        <span className={low ? 'text-amber-700' : undefined}>
                          {' · '}{kitchen?.name} has {formatQuantity(held)} {material.unitAbbreviation}
                          {reorderAt && <>, reorder at {reorderAt}</>}
                        </span>
                      )}
                    </p>
                  )}
                </div>

                <p className="hidden pt-2 text-right text-sm tabular-nums text-gray-600 md:block">
                  {!material
                    ? <span className="text-gray-300">—</span>
                    : material.currentPrice
                      ? <>{formatPeso(material.currentPrice)}<span className="text-xs text-gray-400"> /{material.unitAbbreviation}</span></>
                      : <span className="text-xs text-amber-700">No price yet</span>}
                </p>

                <div className="hidden pt-2 text-right text-sm tabular-nums md:block">
                  {held === null
                    ? <span className="text-gray-300" title={material ? 'Choose a kitchen' : undefined}>—</span>
                    : (
                      <>
                        <span className={low ? 'font-medium text-amber-700' : 'text-gray-700'}>
                          {formatQuantity(held)} {material?.unitAbbreviation}
                        </span>
                        {reorderAt && <span className="block text-xs text-gray-400">reorder at {reorderAt}</span>}
                      </>
                    )}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={line.quantity}
                      onChange={event => updateLine(line.key, { quantity: event.target.value })}
                      placeholder="0"
                      aria-label={`Quantity, line ${index + 1}`}
                      aria-invalid={qtyError !== null}
                      className={`${inputClass} text-right tabular-nums`}
                    />
                    <span className="w-6 shrink-0 text-xs text-gray-500">{material?.unitAbbreviation}</span>
                  </div>
                  {qtyError && <p className="mt-1 text-xs text-red-600">{qtyError}</p>}
                </div>

                <p className="pt-2 text-right text-sm font-medium tabular-nums text-gray-800">
                  {total === null ? <span className="font-normal text-gray-300">—</span> : formatPeso(total.toFixed(2))}
                </p>

                <button
                  type="button"
                  title={lines.length === 1 ? 'A request needs at least one line' : 'Remove line'}
                  aria-label={`Remove line ${index + 1}`}
                  onClick={() => setLines(current => current.filter(other => other.key !== line.key))}
                  disabled={lines.length === 1}
                  className="mt-1 rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 size={16} />
                </button>
              </li>
            )
          })}
        </ul>

        <div className="border-t border-gray-100 px-4 py-3">
          <button
            type="button"
            onClick={() => setLines(current => [...current, emptyLine()])}
            disabled={chosen.length >= materials.length}
            className="flex items-center gap-1.5 text-sm font-medium text-orange-600 hover:text-orange-700 disabled:opacity-40"
          >
            <Plus size={15} />
            Add a material
          </button>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 xl:sticky xl:top-4 xl:col-start-2 xl:row-start-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-gray-500">
            Estimated total
            {chosen.length > 0 && <span className="block text-xs text-gray-400">{chosen.length} {chosen.length === 1 ? 'material' : 'materials'}</span>}
          </span>
          <span className="text-xl font-semibold tabular-nums text-gray-800">{formatPeso(estimatedTotal.toFixed(2))}</span>
        </div>
        {unpriced > 0 && (
          <p className="text-xs text-amber-700">{unpriced} without a reference price, not counted.</p>
        )}

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="grid grid-cols-[1fr_auto] gap-3 xl:grid-cols-1">
          <button type="submit" disabled={submitting} className={primaryButtonClass}>
            {submitting ? 'Saving…' : 'Save draft'}
          </button>
          <Link href="/procurement/requests" className={`${secondaryButtonClass} text-center`}>Cancel</Link>
        </div>
        <p className="text-xs text-gray-400">Nothing is sent for approval until you submit the draft.</p>
      </section>
    </form>
  )
}
