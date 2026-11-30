import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ConversionOrderService } from '@/services/conversion-order.service'
import { ConversionOrderForm } from '@/components/production/ConversionOrderForm'
import { EmptyState } from '@/components/ui/states'

// Always rendered per request: the page reads no searchParams or session itself,
// so at build time Next tried to prerender it and queried the build's
// placeholder database ("Can't reach database server" in every build log).
// The route was dynamic all along; this says so up front (2026-11-30).
export const dynamic = 'force-dynamic'

export default async function NewConversionOrderPage() {
  const { recipes, branches } = await ConversionOrderService.getForm()

  return (
    <div>
      <Link
        href="/production/conversions"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-gray-500 transition-colors hover:text-gray-700"
      >
        <ArrowLeft size={15} />
        Conversions
      </Link>

      <h1 className="text-2xl font-bold text-gray-800">Record a Conversion</h1>
      <p className="mb-6 mt-1 text-sm text-gray-400">
        Record a conversion the kitchen has done — what it used and what it made. It goes straight to accounting;
        stock moves when they approve it.
      </p>

      {/* The service refuses both cases too; these explain why up front. */}
      {recipes.length === 0 ? (
        <Blocked
          title="No conversion recipe yet"
          body="A finished good needs an active conversion BOM (what it is made from, and the added ingredients) before a conversion can be recorded."
        />
      ) : branches.length === 0 ? (
        <Blocked title="No branch to convert at" body="Add an active branch first." />
      ) : (
        <ConversionOrderForm
          recipes={recipes}
          branches={branches}
          initial={{
            // One recipe today (Paksiw from Lechon): pre-chosen when it is the only one.
            bomId:     recipes.length === 1 ? recipes[0].bomId : '',
            // Oldest active branch first: Main Commissary.
            branchId:  branches[0].id,
            sourceQty: '',
            outputQty: '',
            notes:     '',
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
