# 2026-12-10 — Production order form: same layout as purchasing

## What changed

`components/production/ProductionOrderForm.tsx`, used by **New production order** and **Edit** on a draft. This is
layout only: the fields, checks, live preview and API calls are unchanged.

- **xl (≥1280px):** **Materials required** (shortage banner and the 7-column ingredient table) takes the wide left
  column. On the right, a 22rem column holds the **order details** and, below them, a **Summary** card that stays in
  view.
- **Narrower:** details, materials, summary, one under the other.
- **Details card:** Finished good (with the BOM version and batch size under it), Kitchen, Production date, then
  **Batch weight and Batches side by side**, since they are read together. Then Notes.
- **Summary card:**
  - **Planned output** in large type (e.g. 24 kg), with "8 kg × 3 batches" under it. It used to take a whole field
    slot, labelled like an input.
  - **Stock status** from the live preview: green "Everything is in stock at Main Commissary", or red "Short on 2 of
    6 ingredients … It can still be saved; the approver sees the shortage."
  - Field warnings, the error, and **Save draft / Save changes** and **Cancel**.
- Before a finished good is chosen, Materials required shows a dashed placeholder explaining what will appear.

## Why

Owner request ("for production order new page too"), after the same change to the purchase request and draft
purchase order pages. The form stretched two inputs across the full width, and the information that matters most
(ingredients and shortages) sat at the bottom below Notes.

## Files affected

`components/production/ProductionOrderForm.tsx` only.

## Database / API / configuration

None.

## How to test

As `production@kitchen.com`:
1. **Production → Orders → New** on a wide screen. Choose a finished good: details are on the right, and the
   ingredient table fills the left. The Summary shows the planned output and "Everything is in stock…" or the
   shortage line.
2. Raise **Batches** until something runs short (e.g. 30). The banner turns red, and the Summary says "Short on …".
3. Type `0` as Batch weight: the warning shows in the Summary and Save is disabled.
4. Open a draft order → **Edit**: same layout, with the button reading **Save changes**.
5. Narrow the window below 1280px: details, materials, summary stack.

## Risks

None beyond layout. The summary's stock line uses the same preview data as the banner.
