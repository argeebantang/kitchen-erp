import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { todayIsoDate } from '@/lib/dates'
import { trimDecimal } from '@/lib/format'
import { MAX_BATCH_COUNT, ProductionOrderService } from '@/services/production-order.service'
import { ProductionOrderForm } from '@/components/production/ProductionOrderForm'
import { EmptyState } from '@/components/ui/states'

type PageProps = {
  // ?date= from the schedule's "+"; ?good=, ?branch=, ?batches= too from the
  // stock-request demand board's "Plan production" (Week 9 Task 10).
  searchParams: Promise<{ date?: string; good?: string; branch?: string; batches?: string }>
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

// Always rendered per request. It reads searchParams, but in a Promise.all with
// ProductionOrderService.getForm(), so at build time the query started before
// Next saw the page was dynamic, and hit the build's placeholder database
// ("Can't reach database server" in every build log). Said up front (2026-11-30).
export const dynamic = 'force-dynamic'

export default async function NewProductionOrderPage({ searchParams }: PageProps) {
  const [{ goods, branches }, { date, good, branch, batches }] = await Promise.all([ProductionOrderService.getForm(), searchParams])
  const today = todayIsoDate()
  // ?date= comes from "+" on the schedule calendar. A past or malformed date
  // falls back to today rather than pre-filling something the form would reject.
  const plannedDate = date && DATE_PATTERN.test(date) && date >= today ? date : today
  // Unknown or unplannable values are ignored, the same way.
  const prefillGood = goods.find(candidate => candidate.finishedGoodId === good && candidate.unitsMatch)
  const prefillBranch = branches.find(candidate => candidate.id === branch)
  const batchCount = Number.parseInt(batches ?? '', 10)
  const prefillBatches = Number.isInteger(batchCount) && batchCount >= 1 && batchCount <= MAX_BATCH_COUNT ? String(batchCount) : '1'

  return (
    <div>
      <Link
        href="/production/orders"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-gray-500 transition-colors hover:text-gray-700"
      >
        <ArrowLeft size={15} />
        Production orders
      </Link>

      <h1 className="text-2xl font-bold text-gray-800">New Production Order</h1>
      <p className="mb-6 mt-1 text-sm text-gray-400">
        Saved as a draft. The order uses the finished good&apos;s active BOM version at the time you save.
      </p>

      {/* The service refuses both cases too; these explain why up front. */}
      {goods.length === 0 ? (
        <Blocked
          title="Nothing to produce yet"
          body="A finished good needs an active BOM before it can be planned. Create one under Bill of Materials."
        />
      ) : branches.length === 0 ? (
        <Blocked title="No branch to produce at" body="Add an active branch first." />
      ) : (
        <ProductionOrderForm
          goods={goods}
          branches={branches}
          today={today}
          maxBatchCount={MAX_BATCH_COUNT}
          initial={{
            finishedGoodId: prefillGood?.finishedGoodId ?? '',
            batchWeight:    prefillGood ? trimDecimal(prefillGood.batchSize) : '',
            batchCount:     prefillGood ? prefillBatches : '1',
            plannedDate,
            // Oldest active kitchen first: Main Commissary — unless the link named one.
            branchId:       prefillBranch?.id ?? branches[0].id,
            notes:          '',
          }}
        />
      )}
    </div>
  )
}

function Blocked({ title, body }: { title: string; body: string }) {
  return (
    <EmptyState title={title}>{body}</EmptyState>
  )
}
