# 2026-12-10 — New purchase request screen redesigned

## What changed

**Procurement → Purchase Requests → New** (`/procurement/requests/new`):

- **Layout.** The page uses the full width. It was first capped at `max-w-4xl`, which left half of a wide screen
  empty (owner: "a lot of wasted space").
  - **xl (≥1280px):** two columns. **Materials** is on the left. On the right, a 20rem column holds the details
    (Deliver to, Needed by, Notes) and, below them, a **Summary** card (estimated total, Save draft, Cancel) that
    stays in view while scrolling.
  - **Narrower:** details, materials and summary stack in that order, so the kitchen is chosen before the stock
    figures that depend on it.
- **Lines.** One header row replaces the "Material" / "Quantity" labels repeated on every line. From `md` up each
  line is one row: Material \* | Price | On hand | Quantity \* | Estimate. On a phone the header is hidden: the
  material takes the full width with its price and stock under it, and quantity, estimate and remove go on the row
  below.
- **Material picker.** Grouped by category (`<optgroup>`), A–Z, shown as "Name (CODE)". A material already on
  another line is disabled and marked "already added". The service refuses the same material twice, which used
  to surface only after Save.
- **Price and stock per line:** the reference price per unit, and what the chosen kitchen holds with its reorder
  point under it. On hand is amber when below the reorder point. The price says "No price yet" when there is none.
  On a phone the same facts show as one line under the material, for example "₱180.00 / kg · Main Commissary has
  2.13 kg, reorder at 5".
- **Quantity.** The unit shows beside the box. A wrong value is flagged under the box as you type ("A number,
  e.g. 12.5" / "More than 0"), and Save stops with "Fix the quantities marked in red."
- **Lines.** The last line cannot be removed. "Add a material" stops once every material is on a line.
- **Total.** Shows how many materials it covers. If any have no price: "N without a price, not counted".
- **Needed by** cannot be before today.
- **After Save** the new draft opens, where **Submit for approval** is, instead of the list. The subtitle and a
  note by the button say that nothing goes for approval until the draft is submitted.

Unchanged: the production-shortfall and KitchenAI-reorder pre-fills, the payload, and every server check.

## Why

Owner request: "purchase request new UI. make it better". The old form repeated labels on every line, listed
21+ materials as one flat list, hid the unit price, let the same material be picked twice, and gave no stock
context, so the requester had to check Stock Levels on another tab to decide a quantity.

## Files affected

- `components/procurement/PurchaseRequestForm.tsx`: rewritten. New props: `onHand`, `today`.
- `app/(protected)/procurement/requests/new/page.tsx`: loads on-hand figures and today's date; new subtitle.
- `services/inventory.service.ts`: `InventoryService.onHandAtKitchens(kitchenIds, materialIds)`, built on the
  existing `InventoryRepository.levelsAtBranch`. One query per active kitchen (three today).

## Database / API / configuration

None. No schema change, no API change. The on-hand figures are the ones every role already sees on Stock Levels.

## How to test

As `procurement@kitchen.com` / `password123`, with `npm run dev`:

1. **Purchase Requests → New** on a wide screen: Materials on the left; details and the Summary with **Save
   draft** on the right. Choose **Deliver to: Main Commissary**, then add Garlic. The row shows Price ₱180.00 /kg
   and On hand … kg with "reorder at 5" under it, in amber if below 5. Switch the kitchen and On hand changes.
   Narrow the window below 1280px: details move above, the summary below.
2. Add a second line and open its picker. Garlic is greyed out as "already added". Materials are grouped by
   category.
3. Type `abc` as a quantity: "A number, e.g. 12.5" appears in red. Type `0`: "More than 0". Press Save: "Fix the
   quantities marked in red."
4. With one line left, its bin is disabled.
5. Enter a valid quantity and press **Save draft**. The new PR's page opens, with **Submit for approval**.
6. DevTools → iPhone SE: each line is a card with the material on top (price and stock under it) and the quantity
   below; there is no header row.
7. Pre-fills still work: on Stock Levels, open a reorder suggestion's "Create purchase request", or use "Request
   missing materials" on a production order that is short.

The PR created in step 5 is test data. Delete it from the list, or keep it.

## Risks and follow-ups

- The stock hint is a snapshot taken when the page opens. It does not refresh while you type.
- "On order" (open POs) is not in the hint. Stock Levels' reorder logic already counts it. Add it here if
  requesters over-order.
- The picker is still a native `<select>`: type-to-jump works, but not search inside names. With hundreds of
  materials a searchable combobox would be worth it; with 21 it is not.
