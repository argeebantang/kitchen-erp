# 2026-12-10 — Required fields are marked

## What changed

Fields the server refuses when empty now show a red **\*** after their label. Before this, nothing showed which
fields were required. People found out only from the error after pressing Save.

- `components/ui/form.tsx`: `Field` takes `required` (default `false`). The new `RequiredMark` draws the asterisk.
  The `*` is hidden from screen readers, which hear "(required)" instead.
- Conditional marks: write-off **Notes** and the transfer receipt's **What happened** are marked only when the
  reason is *Other*. They used to say "(required)" / "(optional)" in the label text. **Why did it arrive short?**
  is marked, since it appears only when something is short, and then a reason is required.
- Branch **Code** is marked on create only. When editing, it is read-only text.

## Why

Owner request: "some fields are required but no indication".

## Where the marks come from

The marks follow the API's zod schemas and the services' own checks, not guesses. A field is marked when the API
rejects it empty (not `.nullish()`).

| Form | Marked |
|---|---|
| Materials (Master Data) | Code, Name, Category, Unit, Reorder point; price: Unit price, Effective date |
| Finished goods | Code, Name, Category, Unit, Selling price |
| Branches | Code (create), Name, Type |
| Categories / Units | Name, Type / Name, Abbreviation |
| Holidays | Date, Name |
| Purchase request | Deliver to; the Material and Quantity column headings |
| Purchase order | Supplier (needed to submit; a draft saves without it) |
| Receiving report | Received at kitchen, Received on |
| Production order | Finished good, Kitchen, Batch weight, Number of batches, Production date |
| Complete / cancel production | Actual yield / Reason |
| Conversion | Conversion recipe, Kitchen, source used, output made |
| Write-off | Quantity, Reason; Notes when reason is Other |
| Transfer / return | From, To |
| Transfer receipt | Why short (when shown); What happened when reason is Other |
| Stock request | For (outlet), From (kitchen), Needed on |
| Outlet sale | Outlet, Sold on |

Left as is:
- The stock-request decision note already says in words when it is required ("required: less than asked" /
  "required to decline").
- Quantity columns in line tables: the "at least one line" error covers them.
- Report and list filters.

## Files affected

`components/ui/form.tsx` and the 18 form components listed above (`components/master/*Panel.tsx`,
`components/procurement/*Form.tsx`, `components/production/*`, `components/inventory/*Form.tsx`).

## Database / API / configuration

None. This is display only. Validation is unchanged: the API still decides.

## How to test

1. **Master Data → Materials → Add material**: Code, Name, Category, Unit and Reorder point have a red *.
   Description has none.
2. **Branches**: on Add, Code has a *. On Edit, Code is plain text with no *.
3. **Inventory → Write-offs → new**: Notes has no * until Reason is *Other*.
4. **Receive** a transfer and enter less than sent: "Why did it arrive short?" has a *. "What happened" gets one when
   you pick *Other*.
5. **Holidays** (Master Data): Date and Name have a *.

## Risks and follow-ups

- When a schema changes, update the `required` flag by hand. There is no link between the two.
- There is no "* = required" legend. The asterisk is a common convention; add a legend if staff find it unclear.
