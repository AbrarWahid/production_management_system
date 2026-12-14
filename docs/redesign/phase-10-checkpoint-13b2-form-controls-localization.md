# Phase 10 — Checkpoint 13B.2: Form Control Consistency & Indonesian Localization

Base: `debdc60` (13B.1). Scope: three approved UI fixes, frontend only. **Three screenshot baselines need approval; none was updated.**

## 1. Components changed

| File | Change |
|---|---|
| `resources/js/Components/system/Select.jsx` | Trigger `h-10` → `h-11` (44 px). `items={options}` passed to the base-ui root so the trigger shows the option **label**. `''`/`undefined` mapped to `null` so empty form state still shows the placeholder. The base-ui default `▼` text node inside the chevron SVG was removed (it was invisible, but it leaked into `textContent`). |
| `resources/js/Components/system/DatePicker.jsx` | Indonesian locale is built in for both the trigger text (`PPP` → "14 Desember 2026") and the calendar (Indonesian month and weekday names, week starting Monday). The `locale` prop is removed, so a form cannot opt out. |
| `JobSheetEditor.jsx`, `DeliveryOrderEditor.jsx`, `Finance/Invoices/Create.jsx`, `Inquiries/Edit.jsx` | Dropped the now-redundant `locale={idLocale}` and its unused import. |

No change to values, submission code, validation, timezone handling or backend.

## 2. Control height standardisation

Audit (runtime height measurement on 8 form pages at 1440 px, before the fix):
- **Already 44 px:**
  - every `Input` inside `FormField`, because `AuthField` clones the control with `h-11`;
  - explicit `h-11` inputs (customer and RFQ forms);
  - every `DatePicker` trigger.
- **The only standard control off-size:** `Select`, at 40 px.
- **Deliberate exception:** the 4 line-item inputs per row in the DPB Quotation editor (name, material, qty, unit price) are 40 px. This is a dense row editor, like table cells, so they are left as is rather than "standardising everything".

After the fix, every standard text input, select and date trigger measures **44 px** on customer Inquiry edit, Finance invoice create, Logistics DO create and DPB Job Sheet create (asserted by test, §5). The touch-target suites at 390 px (`a11y-final`, `responsive`) still pass. No text is clipped: the label sits in a `line-clamp-1` value slot, and the longest option, "Cash on Delivery (COD)", fits.

## 3. Select label fix

Base-ui displays the raw value unless the root receives `items`. The wrapper now passes its own `options` (`[{value,label}]`) as `items`, so display and data share one source. Examples:
- value `Transfer` → "Transfer Bank";
- value `COD` → "Cash on Delivery (COD)".

`onValueChange`, the hidden form input and the submitted payload still carry the value. Placeholder (empty `''`), default value from props, controlled updates and keyboard selection are all covered by tests.

## 4. Date localization

All 8 DatePicker uses (customer Create ×2, RFQ ×2, customer Edit, Job Sheet, DO, Finance invoice) now display Indonesian dates; previously customer Create and RFQ showed English (`December 14th, 2026`).

The submitted value is unchanged (`yyyy-MM-dd`, via `format(date, 'yyyy-MM-dd')`). Parsing (`new Date(value)`) and timezone behaviour are untouched.

Visual baselines show these fields empty or with already-Indonesian values, so localization causes no screenshot change.

## 5. Tests

New or extended (quality project):
- `components.spec.js` › **kontrol form standar 44 px**, 4 tests: every visible standard input, combobox and date trigger is exactly 44 px on 4 form pages.
- `components.spec.js` › **Select label & DatePicker Indonesia**, 1 test, on customer Inquiry edit. It checks:
  - the trigger shows "Transfer Bank";
  - keyboard Enter / ArrowDown / Enter selects "Cash on Delivery (COD)" and focus returns;
  - the date shows "15 Januari 2027"; the calendar has Indonesian weekday names; picking 20 shows "20 Desember 2026";
  - submitting (request intercepted and aborted, so no write) sends `details[terms_of_payment]=COD` and `details[target_delivery]=2026-12-20`.
- `public.spec.js` RFQ flow: the date trigger matches `^28 <Indonesian month> yyyy$`, the select shows "Transfer Bank", and the payload still has `details[terms_of_payment]=Transfer` and `details[target_delivery]` as `yyyy-MM-28`.
- Existing 13B.1 component tests (Select, Popover, Dialog, DatePicker, Checkbox, Radio keyboard and focus) are unchanged and pass.

| Suite | Result |
|---|---|
| `npm run build` | passed |
| `php artisan test` | 532 passed, 4341 assertions |
| Playwright smoke | 57/57 |
| Playwright print | 5/5 (0 px) |
| Playwright quality (axe, keyboard, responsive, components) | 459 passed, 2 failed: 1 = tablet screenshot pending approval (§6), 1 = test race fixed (below); rerun after the fix: components 12/12, Select tests 24/24 with `--repeat-each=4` |
| Playwright mutation (fresh `e2e.sqlite`) | 26/26 |
| Playwright visual desktop + mobile | 62 passed, 38 skipped, **2 changed (pending approval)** |

**Test race found and fixed:** the new Edit-page Select test failed once in the full quality run (it received "Transfer Bank" instead of "Cash on Delivery (COD)"). Cause: ArrowDown was pressed before base-ui had moved the highlight onto the selected option after opening (it does this asynchronously), so the key was lost and Enter re-selected the current option. A person cannot press keys before seeing the highlight, so this is not a product defect. Both keyboard Select tests now wait for `data-highlighted` before each key; 24/24 repeated runs passed.

## 6. Visual differences (pending approval; baselines NOT updated)

| Snapshot | Change | Cause |
|---|---|---|
| `desktop/customer-customer-inquiries-edit.png` | Page +4 px (1486 → 1490). "Tipe Layanan" and "Metode Pembayaran" selects grow to 44 px; payment shows "Transfer Bank" instead of "Transfer". The payment select now lines up with the "Target Delivery" date field beside it. | Fixes 1 + 2 |
| `mobile/internal-design-system.png` | Page +4 px (11078 → 11082). The gallery select grows to 44 px and shows "Transfer Bank"; everything below shifts 4 px. | Fixes 1 + 2 |
| `quality/responsive-design-system-tablet.png` (768 px, responsive suite) | Page +4 px (7590 → 7594). Same gallery select change; the shift starts at y ≈ 3444. | Fixes 1 + 2 |

The desktop gallery (`desktop/internal-design-system.png`) contains the same select change, but stays within the 0.2 % tolerance (its grid row height is set by a taller neighbour), so it passes and is not flagged. If you approve, it can be refreshed together for accuracy.

No other snapshot changed. Print is untouched.

Evidence, in `docs/redesign/evidence/phase-10/13b2-visual-diff/`:
- `desktop-customer-inquiries-edit-{expected,actual,diff}.png`;
- `mobile-design-system-select-{expected,actual,diff}-crop.png` (crop at y 4560–4800; the full page is 11 k px tall);
- `tablet-design-system-select-{expected,actual,diff}-crop.png` (260 px crop around the first changed row).

## 7. Remaining risks

- **Calendar month:** the calendar opens on the current month, not the month of the selected date. This is pre-existing behaviour, kept; `defaultMonth` would be a small UX improvement for 13E.
- **Timezone:** `new Date('yyyy-MM-dd')` parses as UTC midnight. In a browser west of UTC the trigger could show the previous day. Pre-existing and out of scope; all users are in WIB (+7).
- **Dense editor inputs:** the Quotation line-item inputs remain 40 px by design (§2).
- **Manual review:** screen-reader output of the localized date and select label has not been manually verified; only the automated name and text assertions ran.

## 8. Safety

No backend, business logic, migration, authorization, Finance, API contract, print template or baseline change. Migration 12J remains pending in development. Production NO-GO. Nothing pushed or deployed.

## 9. GO/NO-GO

- **13B.2 implementation: GO (local).** All three fixes are verified and every functional suite passes. The 3 snapshot changes listed in §6 match the approved fixes exactly and await your approval before `--update-snapshots` is run for those names only.
- **Production: NO-GO** (unchanged).
