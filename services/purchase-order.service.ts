import { POStatus, Prisma, Role } from '@prisma/client'
import { toDecimalString } from '@/lib/decimal'
import {
  PurchaseOrderRepository,
  PurchaseOrderListFilters,
  PurchaseOrderWithDetail,
} from '@/repositories/purchase-order.repository'
import { ItemPriceRepository } from '@/repositories/item-price.repository'
import { SupplierRepository } from '@/repositories/supplier.repository'
import { ApprovalRepository } from '@/repositories/approval.repository'
import { SupplierService, type LeadTimeSource } from '@/services/supplier.service'
import type { ApprovalDto } from '@/services/purchase-request.service'
import { getNotificationQueue, PO_DECIDED, PO_SUBMITTED, type PurchaseOrderJob } from '@/lib/queue'
// Pages read the sortable columns from the service, never from a repository.
export { PURCHASE_ORDER_SORT_KEYS, type PurchaseOrderSortKey } from '@/repositories/purchase-order.repository'


export type PurchaseOrderLineDto = {
  id: string
  materialId: string
  materialCode: string
  materialName: string
  unitAbbreviation: string
  quantity: string
  unitCost: string
  totalCost: string
}

export type PurchaseOrderDetailDto = {
  decisions: ApprovalDto[]  
  id: string
  poNumber: string
  status: POStatus
  supplierId: string | null
  supplierName: string | null
  supplierEmail: string | null
  supplierPhone: string | null
  supplierAddress: string | null
  purchaseRequestId: string | null
  submittedById: string | null
  prNumber: string | null
  /** The kitchen it is for, from its request (Week 10 Task 4); null on an old order whose kitchen is unknown. */
  deliverTo: { id: string; name: string; address: string | null } | null
  expectedDelivery: string | null
  notes: string | null
  totalAmount: string
  createdAt: string
  lines: PurchaseOrderLineDto[]
}

export type PurchaseOrderSummaryDto = {
  id: string
  poNumber: string
  status: POStatus
  supplierName: string | null
  prNumber: string | null
  lineCount: number
  totalAmount: string
  expectedDelivery: string | null
  /** Who sent it for approval; null on a draft and on orders older than the column. */
  submittedById: string | null
  submittedByName: string | null
  /** When (Week 11 Task 1); null while a draft and on older orders. */
  submittedAt: string | null
  createdAt: string
}

/**
 * What one supplier would charge for a draft's lines (2026-12-10), so
 * procurement can compare before choosing. Priced exactly as updateDraft
 * re-prices on Save, so the preview is what Save stores.
 */
export type SupplierQuoteDto = {
  supplierId: string
  supplierName: string
  /** Null when only the default is known: nothing worth showing. */
  leadTime: { days: number; source: Exclude<LeadTimeSource, 'default'> } | null
  total: string
  /** Lines priced from this supplier's own quote; the rest use the reference price or the line's current cost. */
  quotedLines: number
  /** By line id. */
  lines: Record<string, { unitCost: string; totalCost: string; quoted: boolean }>
}

export type PurchaseOrderResult<T> =
  | { success: true;  data: T }
  | { success: false; error: string; status: number }



export type UpdatePurchaseOrderInput = {
  supplierId?: string | null
  expectedDelivery?: string | null
  notes?: string | null
}

type Viewer = { userId: string; role: string }

/**
 * Queues a notification job after the change it reports has committed. A
 * queue failure never fails the user's action (docs/architecture.md).
 */
async function enqueue(jobName: string, purchaseOrderId: string): Promise<void> {
  try {
    await getNotificationQueue().add(jobName, { purchaseOrderId } satisfies PurchaseOrderJob)
  } catch (err) {
    console.error(`[PurchaseOrderService] could not enqueue ${jobName}`, err)
  }
}

function statusText(status: POStatus) {
  return status.replace(/_/g, ' ').toLowerCase()
}

function canSource(role: string) {
  return role === Role.PROCUREMENT_MANAGER || role === Role.ADMIN
}

async function toDetailDto(po: PurchaseOrderWithDetail): Promise<PurchaseOrderDetailDto> {
  const decisions = await ApprovalRepository.findByReference('PurchaseOrder', po.id)
  return {
    id:                po.id,
    poNumber:          po.poNumber,
    status:            po.status,
    supplierId:        po.supplierId,
    supplierName:      po.supplier?.name ?? null,
    supplierEmail:     po.supplier?.email ?? null,
    supplierPhone:     po.supplier?.phone ?? null,
    supplierAddress:   po.supplier?.address ?? null,
    purchaseRequestId: po.purchaseRequestId,
    submittedById:     po.submittedById,
    prNumber:          po.purchaseRequest?.prNumber ?? null,
    deliverTo:         po.deliverTo,
    expectedDelivery:  po.expectedDelivery?.toISOString() ?? null,
    notes:             po.notes,
    totalAmount:       toDecimalString(po.totalAmount),
    createdAt:         po.createdAt.toISOString(),
    lines: po.items.map(item => ({
      id:               item.id,
      materialId:       item.materialId,
      materialCode:     item.material.code,
      materialName:     item.material.name,
      unitAbbreviation: item.material.unit.abbreviation,
      quantity:         toDecimalString(item.quantity),
      unitCost:         toDecimalString(item.unitCost),
      totalCost:        toDecimalString(item.totalCost),
    })),
    decisions: decisions.map(decision => ({
      id:           decision.id,
      decision:     decision.decision,
      remarks:      decision.remarks,
      approverName: decision.approver.name,
      decidedAt:    decision.decidedAt.toISOString(),
    })),
  }
}

export const PurchaseOrderService = {
  /**
   * No viewer scoping, unlike purchase requests. A purchase request belongs to
   * whoever raised it; a purchase order belongs to the organisation. Every role
   * that middleware.ts lets reach /procurement/orders — ADMIN,
   * PROCUREMENT_MANAGER, ACCOUNTING — needs the whole picture to source or to
   * approve.
   */
  async list(filters: PurchaseOrderListFilters = {}) {
    const { rows, total } = await PurchaseOrderRepository.findMany(filters)

    return {
      purchaseOrders: rows.map<PurchaseOrderSummaryDto>(po => ({
        id:               po.id,
        poNumber:         po.poNumber,
        status:           po.status,
        supplierName:     po.supplier?.name ?? null,
        prNumber:         po.purchaseRequest?.prNumber ?? null,
        lineCount:        po._count.items,
        totalAmount:      toDecimalString(po.totalAmount),
        expectedDelivery: po.expectedDelivery?.toISOString() ?? null,
        submittedById:    po.submittedById,
        submittedByName:  po.submittedBy?.name ?? null,
        submittedAt:      po.submittedAt?.toISOString() ?? null,
        createdAt:        po.createdAt.toISOString(),
      })),
      total,
    }
  },

    async getById(id: string): Promise<PurchaseOrderResult<PurchaseOrderDetailDto>> {
    const po = await PurchaseOrderRepository.findById(id)
    if (!po) {
      return { success: false, error: 'Purchase order not found', status: 404 }
    }
    return { success: true, data: await toDetailDto(po) }
  },

  /**
   * The data for the PDF. Only an approved (or already sent) order is a
   * document worth printing: a draft's supplier and prices can still change, a
   * pending one may be rejected, and a PDF of either would circulate as if it
   * were authorised. The detail page hides the download link for the same
   * statuses; this is the check that holds when the URL is typed by hand.
   */
  async getForPdf(id: string): Promise<PurchaseOrderResult<PurchaseOrderDetailDto>> {
    const result = await PurchaseOrderService.getById(id)
    if (!result.success) return result

    if (result.data.status !== POStatus.APPROVED && result.data.status !== POStatus.SENT) {
      return {
        success: false,
        error:   `This order is ${statusText(result.data.status)} — only an approved order can be exported`,
        status:  409,
      }
    }

    return result
  },

  /**
   * Edits a DRAFT order and re-prices every line for the chosen supplier.
   *
   * The role check lives here rather than in middleware because it is not a
   * path rule: accounting must reach /api/purchase-orders to approve orders,
   * but sourcing is procurement's job. Same URL, different action.
   */
  async updateDraft(
    id: string,
    input: UpdatePurchaseOrderInput,
    viewer: { role: string },
  ): Promise<PurchaseOrderResult<PurchaseOrderDetailDto>> {
    if (viewer.role !== Role.PROCUREMENT_MANAGER && viewer.role !== Role.ADMIN) {
      return { success: false, error: 'Only procurement can edit a purchase order', status: 403 }
    }

    const po = await PurchaseOrderRepository.findById(id)
    if (!po) {
      return { success: false, error: 'Purchase order not found', status: 404 }
    }

    if (po.status !== POStatus.DRAFT) {
      return {
        success: false,
        error:   `This order is ${po.status.replace(/_/g, ' ').toLowerCase()} and can no longer be edited`,
        status:  409,
      }
    }

    const supplierId = input.supplierId ?? null

    if (supplierId !== null && (await SupplierRepository.findById(supplierId)) === null) {
      return { success: false, error: 'Supplier not found', status: 400 }
    }

    // One query prices every line. A null supplierId resolves to reference
    // prices, which is also what un-setting a supplier should do.
    const prices = await ItemPriceRepository.findPricesAsOf(
      po.items.map(item => item.materialId),
      new Date(),
      supplierId,
    )

    let totalAmount = new Prisma.Decimal(0)

    const lines = po.items.map(item => {
      // Keep the existing cost when nothing is on record, rather than zeroing a
      // line that was already priced when the order was created.
      const unitCost  = prices.get(item.materialId)?.unitPrice ?? item.unitCost
      const totalCost = unitCost.mul(item.quantity)
      totalAmount = totalAmount.add(totalCost)
      return { id: item.id, unitCost, totalCost }
    })

    const updated = await PurchaseOrderRepository.updateDraft({
      id,
      supplierId,
      expectedDelivery: input.expectedDelivery ? new Date(input.expectedDelivery) : null,
      notes:            input.notes ?? null,
      totalAmount,
      lines,
    })

    return { success: true, data: await toDetailDto(updated) }
  },

  /**
   * Every active supplier's price for a draft's lines, cheapest total first
   * (2026-12-10). One price query per supplier, and there are a handful. Uses
   * updateDraft's rule: the supplier's own price, else the reference price,
   * else the line's current cost.
   */
  async supplierQuotes(po: PurchaseOrderDetailDto): Promise<SupplierQuoteDto[]> {
    const materialIds = po.lines.map(line => line.materialId)
    const [suppliers, leadTimes] = await Promise.all([SupplierRepository.findAllActive(), SupplierService.leadTimes()])
    const priced = await Promise.all(
      suppliers.map(supplier => ItemPriceRepository.findPricesAsOf(materialIds, new Date(), supplier.id)),
    )

    const quotes = suppliers.map((supplier, index): SupplierQuoteDto => {
      let total = new Prisma.Decimal(0)
      let quotedLines = 0
      const lines: SupplierQuoteDto['lines'] = {}
      for (const line of po.lines) {
        const price    = priced[index].get(line.materialId)
        const unitCost = price ? new Prisma.Decimal(price.unitPrice) : new Prisma.Decimal(line.unitCost)
        const lineCost = unitCost.mul(line.quantity)
        const quoted   = price?.supplierId === supplier.id
        if (quoted) quotedLines++
        total = total.add(lineCost)
        lines[line.id] = { unitCost: toDecimalString(unitCost), totalCost: toDecimalString(lineCost), quoted }
      }
      const lead = leadTimes.get(supplier.id)
      return {
        supplierId:   supplier.id,
        supplierName: supplier.name,
        leadTime:     lead && lead.source !== 'default' ? { days: lead.days, source: lead.source } : null,
        total:        toDecimalString(total),
        quotedLines,
        lines,
      }
    })

    return quotes.sort((a, b) => new Prisma.Decimal(a.total).comparedTo(b.total))
  },

   /**
   * DRAFT → PENDING_APPROVAL. Procurement only, and only with a supplier: the
   * schema allows a null supplierId (a PR never names one), so this is the one
   * place that guarantees an order reaching accounting can actually be sent.
   */
  async submit(id: string, viewer: Viewer): Promise<PurchaseOrderResult<PurchaseOrderDetailDto>> {
    if (!canSource(viewer.role)) {
      return { success: false, error: 'Only procurement can submit a purchase order', status: 403 }
    }

    const po = await PurchaseOrderRepository.findById(id)
    if (!po) {
      return { success: false, error: 'Purchase order not found', status: 404 }
    }

    if (po.status !== POStatus.DRAFT) {
      return {
        success: false,
        error:   `This order is already ${statusText(po.status)} and cannot be submitted`,
        status:  409,
      }
    }

    if (po.supplierId === null) {
      return { success: false, error: 'Choose a supplier before submitting', status: 400 }
    }

    if (po.items.length === 0) {
      return { success: false, error: 'A purchase order needs at least one line', status: 400 }
    }

    const updated = await PurchaseOrderRepository.submit({ id, submittedById: viewer.userId })
    if (!updated) {
      return { success: false, error: 'This order changed while you were submitting it — reload and try again', status: 409 }
    }

    await enqueue(PO_SUBMITTED, id) // the approvers (Week 11 Task 2)
    return { success: true, data: await toDetailDto(updated) }
  },

  /**
   * PENDING_APPROVAL → APPROVED | REJECTED. Called from POST /api/approvals,
   * which middleware already restricts to ACCOUNTING and ADMIN.
   */
  async applyDecision(
    id: string,
    viewer: Viewer,
    decision: 'APPROVED' | 'REJECTED',
    remarks: string | null,
  ): Promise<PurchaseOrderResult<PurchaseOrderDetailDto>> {
    const po = await PurchaseOrderRepository.findById(id)
    if (!po) {
      return { success: false, error: 'Purchase order not found', status: 404 }
    }

    // submittedById is set once, while the order is a DRAFT, and never changes
    // after — so this read cannot go stale the way a status can. Null means the
    // order predates the column; there is nobody to compare against.
    if (po.submittedById !== null && po.submittedById === viewer.userId) {
      return {
        success: false,
        error:   'You cannot approve an order you submitted — someone else has to decide it',
        status:  403,
      }
    }

    if (po.status !== POStatus.PENDING_APPROVAL) {
      return {
        success: false,
        error:   `This order is ${statusText(po.status)} and is no longer awaiting a decision`,
        status:  409,
      }
    }

    if (decision === 'REJECTED' && (remarks === null || remarks.trim() === '')) {
      return { success: false, error: 'Give a reason when rejecting', status: 400 }
    }

    const updated = await PurchaseOrderRepository.decide({
      id,
      approverId: viewer.userId,
      decision,
      remarks,
    })
    if (!updated) {
      return { success: false, error: 'This order was decided by someone else just now', status: 409 }
    }

    await enqueue(PO_DECIDED, id) // whoever submitted it (Week 11 Task 2)
    return { success: true, data: await toDetailDto(updated) }
  },

  /** APPROVED → SENT. Procurement only. A status flip for now; no email goes out. */
  async markSent(id: string, viewer: Viewer): Promise<PurchaseOrderResult<PurchaseOrderDetailDto>> {
    if (!canSource(viewer.role)) {
      return { success: false, error: 'Only procurement can mark an order as sent', status: 403 }
    }

    const po = await PurchaseOrderRepository.findById(id)
    if (!po) {
      return { success: false, error: 'Purchase order not found', status: 404 }
    }

    if (po.status !== POStatus.APPROVED) {
      return {
        success: false,
        error:   `This order is ${statusText(po.status)} — only an approved order can be marked as sent`,
        status:  409,
      }
    }

    const updated = await PurchaseOrderRepository.markSent(id)
    if (!updated) {
      return { success: false, error: 'This order changed while you were saving — reload and try again', status: 409 }
    }

    return { success: true, data: await toDetailDto(updated) }
  },
}