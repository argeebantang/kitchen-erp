# 2026-12-10 — Record a Conversion: same layout as purchasing and production

## What changed

`components/production/ConversionOrderForm.tsx` (**Production → Conversions → Record a conversion**). This is
layout only: the fields, checks, live preview, API call and the "not enough source" block are unchanged.

- **xl (≥1280px):** **What this conversion moves** (source lots, added ingredients, output lot) takes the wide left
  column. On the right, the **details** and a **Summary** card that stays in view.
- **Narrower:** details, effect, summary, one under the other.
- **Details card:** Conversion recipe (with the one-batch rule under it), Kitchen, then **source used and output made
  side by side**, since they are read together. Then Notes.
- **Summary card**, from the live preview:
  - **Made** in large type, with "90% of the 3.333 kg expected" under it.
  - The source line: green "enough at Main Commissary (… available)", or red "Not enough … It cannot be submitted."
  - **Cost** and cost per unit once the preview can price it.
  - Field warnings, the error, and **Submit for approval** / Cancel, with "there is no draft" under them.
- Before a recipe and kitchen are chosen, the effect area shows a dashed placeholder.

## Why

Owner request ("the conversion page new too"), after the same change to the purchase request, draft purchase order
and production order forms.

## Files affected

`components/production/ConversionOrderForm.tsx` only.

## Database / API / configuration

None.

## How to test

As `production@kitchen.com`, **Production → Conversions → Record a conversion** on a wide screen:
1. The recipe is pre-chosen (there is one). The effect is on the left, details and summary on the right.
2. Enter Lechon used `2` and Paksiw made `3`. The summary shows "3 kg" and "90% of the 3.333 kg expected". In dev
   data Main Commissary has 0 kg Lechon available, so the red "Not enough…" line shows and Submit is disabled.
   Switch to a kitchen with Lechon to see the green line and the cost.
3. Narrow below 1280px: details, effect, summary stack.

Submitting sends a real approval request to accounting (and an email if the worker runs). Only submit if you want one.
