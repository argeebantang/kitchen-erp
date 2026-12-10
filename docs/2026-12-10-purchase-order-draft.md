# 2026-12-10 — Draft purchase order screen redesigned

## What changed

A purchase order has no "new" page: approving a purchase request creates a **draft** PO, and procurement completes
it on the order's own page (`/procurement/orders/[id]`). For procurement (and admin) that draft view is redesigned.
Every other status, and accounting's view of a draft, are unchanged.

- **Layout** (same frame as the new purchase request, `docs/2026-12-10-purchase-request-form.md`). At xl (≥1280px):
  **Lines** on the left; **Supplier, Expected delivery, Notes** on the right, with a **Summary** card under them that
  stays in view. Narrower screens stack them in that order (supplier first).
- **Supplier comparison.** The dropdown is replaced by one card per active supplier, lowest total first:
  - what that supplier would charge for these lines today, with **Lowest** on the cheapest;
  - how many items they quote themselves, in amber when not all ("Quotes 1 of 4 items; the rest at reference
    price");
  - their delivery time, measured ("usually delivers in 2 days") or promised ("promises 3 days").
- **Live preview.** Choosing a supplier re-prices the lines table and the total at once. Lines not quoted by that
  supplier are marked "reference price". This used to happen only after Save.
- **Expected delivery** cannot be before today. With a supplier chosen, a link fills in today + their lead time
  ("Use Dec 12 (2 days from today)").
- **One place to finish.** Summary: total, **Submit for approval** and **Save draft**. Submit saves first, then
  submits, so you no longer have to Save before Submit becomes available (the old "Choose a supplier and save
  before submitting" box is gone). Save is enabled only with unsaved changes, which are flagged in amber.
- **Fixed on the way:**
  - The error message rendered beside the Save button, squeezed into a right-aligned row. It now sits above the
    buttons.
  - Accounting was shown an editable form on a draft whose Save the server always refused. Accounting now gets
    the read-only view, which says "Not chosen yet" instead of a blank supplier name.

## Why

Owner request after the purchase request redesign: "the purchase order new page too". The draft page had the same
wasted space, put the lines at the bottom, chose a supplier blind (prices changed only after Save), and needed Save
then Submit in two separate boxes.

## Files affected

- `services/purchase-order.service.ts`: `SupplierQuoteDto` and `PurchaseOrderService.supplierQuotes(po)`. It
  prices with **updateDraft's rule**: the supplier's own price, else the reference price, else the line's current
  cost. So the preview is exactly what Save stores. It runs one `findPricesAsOf` per active supplier (3 today), and
  lead times come from the existing `SupplierService.leadTimes()`.
- `components/procurement/PurchaseOrderForm.tsx`: rewritten as the whole draft editor. New props: `lines`, `quotes`,
  `savedTotal`, `today`; `suppliers` removed.
- `app/(protected)/procurement/orders/[id]/page.tsx`: shows the editor when the order is a draft and the viewer is
  procurement or admin; otherwise the existing view. `SupplierRepository` is no longer imported here.
- `PurchaseOrderActions` "submit" mode is no longer used by this page ("send" still is). Left in place.

## Database / API / configuration

None. Save still uses `PATCH /api/purchase-orders/[id]` and Submit `POST /api/purchase-orders/[id]/submit`, now
called one after the other.

## Verified

- As procurement, draft PO-000256 lists Bantang Meat Supply ₱11,655 (Lowest, quotes 1 of 4, 1 day), Nueva Ecija
  ₱12,226 (1 of 4, 2 days), Divisoria ₱12,250.60 (2 of 4, 4 days). Saving with Bantang stored `totalAmount` 11655,
  the same as the preview. Clearing the supplier went back to 12280 (reference prices).
- As accounting, the same draft shows the read-only view with "Not chosen yet" and no buttons.
- Submit was **not** run by script: it queues an email to accounting.

## How to test

Test data prepared: **PO-000256** (from PR-000264, notes "claude test"), a draft for Main Commissary with Garlic,
Pork Belly, Salt and Cane Vinegar, no supplier yet.

1. As `procurement@kitchen.com`, open **Purchase Orders → PO-000256** on a wide screen. Lines are on the left;
   three supplier cards, Lowest first, are on the right.
2. Click each supplier. The unit costs and total change at once; unquoted lines say "reference price". "Unsaved
   changes" appears.
3. Click **Use …** under Expected delivery: the date fills in from the supplier's lead time.
4. **Save draft**, then reload: the supplier, date and total are kept.
5. **Submit for approval**: the status becomes Pending approval. Accounting gets the usual notification, and an
   email if the worker is running.
6. As `accounting@kitchen.com`, open a draft PO (make another, or look before step 5): read-only, "Not chosen yet".

## Risks and follow-ups

- **Quotes are a snapshot** from page load. A price recorded in Master Data meanwhile shows after reload, and Save
  always uses the current price.
- **"Lowest" is by total only.** A supplier quoting 1 of 4 items can come out lowest thanks to reference prices on
  the rest. The coverage line says so in amber. Ranking by coverage first is a business choice, left as is.
- Peso amounts on this page show without thousands separators (₱11655.00). That is `formatPeso`, used across the
  app; changing it is a separate, app-wide decision.
