# Phase 10 — Checkpoint 13B.1: Native PMS UI Components

Base: `41a9bf2` (13B final). Scope: frontend only. Backend, data, routes, print templates and visual baselines untouched.

## 1. Audit of the 16 legacy components

All 16 files in `resources/js/Components/primitives/` came from the shadcn/ui generator (moved there in 13B). Every one had a consumer except `separator` (only used inside `field`).

| Legacy | Consumer files | What PMS actually used | Dependency | Keyboard / a11y need | Migration risk |
|---|---|---|---|---|---|
| button | 40 (+3 primitives) | all 9 variants, 7 sizes, `loading`, `buttonVariants()` on 26 Links | base-ui Button, cva | native button, focus ring, `type="button"` default | Medium (widest use; implicit type) |
| badge | 2 | only `tone` + `dot` (StatusBadge, gallery) | base-ui useRender, cva | none (text) | Low |
| card | 2 | Card/Header/Title/Description/Content | — | none | Low |
| separator | 0 external | only inside `field` | base-ui Separator | decorative | None |
| label | 7 | plain `<label>` | — | `htmlFor` | Low |
| input | 22 | text/number/file inputs | base-ui Input | label/aria wiring by caller | Low |
| textarea | 10 | auto-growing textarea | — | same | Low |
| field | 3 | Field, FieldGroup, FieldLabel, FieldError (vertical only) | cva, label, separator | error `role="alert"` | Low |
| checkbox | 1 (Login) | checked/onCheckedChange | base-ui Checkbox | role checkbox, Space | Low |
| radio-group | 1 (DPB evaluation, 4 groups) | RadioGroup + item | base-ui Radio/RadioGroup | roving arrow keys | Low |
| table | 10 | 6 parts; density/sticky only in gallery | — | semantic table | Low (mechanical) |
| popover | 7 | 6× date-picker shell, 1× info popover | base-ui Popover | focus in/out, Escape, positioning | Medium |
| calendar | 6 | `mode="single"` only | react-day-picker | grid keyboard | Medium |
| select | 5 (9 instances) | static option lists | base-ui Select | listbox, typeahead, Escape | Medium |
| alert-dialog | 5 (3 via named import, 2 via `AlertDialogAction` only) | confirm dialogs + 1 payment form | base-ui AlertDialog | focus trap, return focus, inert page | Medium |
| sonner | 1 (`app.jsx`) | Toaster | sonner | live region (sonner) | Low |

## 2. Usage and replacement matrix

All replacements live in `resources/js/Components/system/` (the place AGENTS.md prescribes). The legacy folder is deleted (`git rm`), and no import points to `components/primitives` or `components/ui` any more.

| Legacy | PMS replacement | API change |
|---|---|---|
| button | `Button.jsx`: `Button` (default) + `buttonClasses()` | Native `<button>`, `type="button"` unless set. Variants renamed to PMS terms (`default`→`primary`, `destructive`→`danger-soft`), sizes `md` instead of `default`. Plain lookup maps, no cva. Button-group/dark-mode branches dropped (unused). |
| badge | folded into `StatusBadge.jsx` | Generic Badge removed; status pills are the only badge in PMS. Tone+dot map is local; labels still come from `lib/status.js`. |
| card | `Card.jsx`: `Card`, `Card.Header/Title/Description/Body` | Compound API; footer removed (unused). |
| separator | removed | No consumer. |
| label, field | `Field.jsx`: `Label`, `FieldLabel`, `FieldGroup`, `Field`, `FieldError` | Vertical only; horizontal/responsive orientations, FieldSet/Legend/Content/Title/Description/Separator, and `errors[]` parsing removed (unused). |
| input, textarea | `Input.jsx`: `Input`, `Textarea`, `controlClasses` | Native elements; one shared control style. |
| checkbox, radio-group | `Choice.jsx`: `Checkbox`, `RadioGroup`, `Radio` | One shared control style; base-ui primitives kept. |
| table | `DataTable.jsx`: `DataTable` + `.Header/.Body/.Row/.Head/.Cell` | Compound API; footer/caption and the `comfortable` density removed (unused). |
| popover | `Popover.jsx`: `<Popover trigger title description>` | Data-driven header. The positioned popup (`PopoverPopup`) is shared with DatePicker. |
| calendar + 6 popover date pickers | `DatePicker.jsx` | Each date field was about 20 lines of copied Popover+Button+Calendar code; now one component (`value`/`onChange` in `yyyy-MM-dd`, `labelledBy`, `describedBy`, `invalid`, `appearance="field" or "soft"`, `icon`). The calendar is internal: single mode only, without range, week-number, dropdown or RTL branches. |
| select | `Select.jsx`: `<Select options placeholder …>` | Options are data (`[{value,label}]`) instead of JSX children; the trigger receives id/aria props directly. |
| alert-dialog | `Dialog.jsx`: `Dialog` + `.Header/.Title/.Description/.Footer/.Close` | Root, portal, backdrop and popup are one component. `AlertDialogAction` replaced by a plain `Button`. Media and size variants removed (unused). `ConfirmDialog` is built on it. |
| sonner | `Toaster.jsx` | Same sonner configuration; dead `cn-toast` class removed. |

**Visual parity.** The utility classes that define the approved look are kept per variant, so the result is pixel-identical (see §7). Removed: classes that never matched in PMS (dark mode, button-group, RTL, media-slot, range selection), shadcn `data-slot` attributes, and cva/`useRender` indirection. The one remaining `data-slot="select-value"` is an internal hook between the Select trigger and its value.

**Dead class found during migration.** Consumers passed `h-11` to SelectTrigger, but the legacy `data-[size=default]:h-10` had higher specificity, so selects always rendered at 40 px. The new Select keeps 40 px (the approved baselines), and the dead `h-11` was removed from 6 call sites. Aligning selects to 44 px (DatePicker height) is a design **proposal** that would change at least the customer Inquiry edit/create and RFQ screenshots. It is not applied.

## 3. Internal component architecture

- Simple surfaces (`Card`, `DataTable`, `Field`, `Input`, `StatusBadge`) use native elements, `cn()` for override merging, and no runtime dependency.
- Interactive controls with non-trivial accessibility (`Dialog`, `Popover`, `DatePicker`, `Select`, `Checkbox`, `Radio`) wrap `@base-ui/react` primitives. Focus trap, roving focus, positioning and ARIA are not re-implemented.
- Inside `system/`, imports are direct file imports, which avoids barrel cycles. The `index.js` barrel is unchanged.
- Each file starts with a short doc comment giving its usage and keyboard contract.

## 4. CSS changes

`resources/css/design-system/primitives.css` (637 lines, the former `shadcn/tailwind.css`) is deleted. A usage audit of the JSX found only these in use: `data-open`, `data-closed`, `data-checked`, `data-disabled` (base-ui state attributes) and `no-scrollbar` (SegmentedFilter). The following were all unused: accordion keyframes, 18 `scroll-fade*` utilities, 8 `shimmer*` utilities, the `data-unchecked/selected/active/horizontal/vertical` variants and the Radix `data-state` branches.

The new `resources/css/design-system/interaction.css` (19 lines) contains:
- 4 variants matching base-ui attributes only, wrapped in `:where()`, so the legacy zero-specificity cascade is preserved (a state never outranks focus or invalid styling);
- `no-scrollbar`.

## 5. Dependencies

- **Removed:** `class-variance-authority` (no remaining importer, verified by grep across `resources/`).
- **Kept:**
  - `@base-ui/react`: accessible primitives (Dialog, Popover, Select, Checkbox, Radio), plus the shell Menu and the RFQ/mobile dialogs.
  - `clsx` and `tailwind-merge`: `cn()` in `lib/utils`.
  - `tw-animate-css`: popup enter/exit animations.
  - `react-day-picker`: DatePicker.
  - `date-fns`: formatting.
  - `sonner`: toasts.
  - `lucide-react`: icons.

No shadcn CLI was used, and shadcn was not reinstalled.

## 6. Accessibility and interaction tests

New `tests/e2e/components.spec.js` (added to the `quality` project), 7 tests:
- **Button:** every button in the gallery has an explicit type; a loading button is disabled with `aria-busy`.
- **Select:** opens with Enter, 2 options, ArrowDown+Enter selects "COD", focus returns; Escape closes and returns focus.
- **Popover:** opens with Enter as a dialog named by its title, sets `aria-expanded`; Escape closes and returns focus.
- **Dialog:** under `prefers-reduced-motion: reduce` the computed animation duration is ≤ 1 ms.
- **DatePicker (Finance invoice):** the trigger is named by its visible label and described by its hint; Enter opens the grid; picking a day fills the value; Escape closes and returns focus.
- **Checkbox (login):** Space toggles it; clicking the label toggles it.
- **RadioGroup (DPB evaluation):** ArrowDown moves both selection and focus.

Existing keyboard, focus-trap, axe (WCAG 2.2 AA) and responsive suites all pass (§9).

### Intermittent 13B failures

1. **RFQ dropdown contrast.**
   - **Evidence:** a probe measured the RFQ dialog right after `toBeVisible()`. Running were CSS transitions (opacity, scale, translate) plus the 500 ms `enter` animation, and the effective opacity of `[data-slot="select-value"]` was **0.06**. axe computes contrast with opacity, so the result depended on timing.
   - **Cause:** the test sampled mid-fade. It is not an application contrast defect, since the settled dialog passes.
   - **Fix:** `openRfq()` in `tests/e2e/public.spec.js` now awaits `getAnimations({subtree:true})` before continuing. `public.spec.js` passes 17/17.
2. **Full-page accessibility scan timeout.**
   - Not reproduced: it passed in the full quality run and alone.
   - **Evidence:** the report-only test scans every legacy page serially in one test with a 600 s budget. Alone it took **1.6 min**, so a timeout needs more than a 6× slowdown. The 13B run combined five Playwright projects on 4 workers.
   - **Assessment:** CPU contention in combined runs is the likely cause, but this is not proven. Unchanged in this checkpoint; recommendation in §11.

## 7. Visual regression

`npm run test:e2e:visual` against the official baselines (including the 8 approved in 13B): **64 passed, 38 skipped by design, 0 failed**.

The first run caught one regression, customer Inquiry edit at +4 px, caused by the dead `h-11` described in §2. It was fixed in code; no baseline was updated. `git status tests/e2e/__screenshots__` is clean.

## 8. Print regression

`npm run test:e2e:print`: **5/5 passed at 0 pixels**. Print templates are untouched.

## 9. Test results (final code)

| Suite | Result |
|---|---|
| `npm run build` | passed |
| `php artisan test` | 532 passed, 4341 assertions |
| Playwright smoke | 57/57 |
| Playwright print | 5/5 (0 px) |
| Playwright visual desktop + mobile | 64 passed, 38 skipped, 0 failed |
| Playwright quality (incl. 7 new component tests) | 456/456 (8.9 min) |
| Playwright mutation (fresh `e2e.sqlite`) | 26/26 |
| `public.spec.js` after RFQ wait fix | 17/17 |
| a11y full-page scan alone | passed (1.6 min) |

Suites were run sequentially, not as a single combined run.

## 10. Files changed

- **Added:**
  - `resources/js/Components/system/`: Button, Card, Choice, DataTable, DatePicker, Dialog, Field, Input, Popover, Select, Toaster (`.jsx`);
  - `resources/css/design-system/interaction.css`;
  - `tests/e2e/components.spec.js`;
  - this report.
- **Deleted:** `resources/js/Components/primitives/*` (16 files) and `resources/css/design-system/primitives.css`.
- **Modified:**
  - `StatusBadge.jsx` and `ConfirmDialog.jsx`;
  - 41 consumer pages and components (import and API migration only);
  - `app.jsx` and `resources/css/app.css`;
  - `package.json` / `package-lock.json` (cva removed);
  - `playwright.config.js` (quality testMatch +`components`);
  - `tests/e2e/public.spec.js` (wait for entrance animation);
  - `AGENTS.md`.

No backend, controller, model, migration, route, authorization, Finance, numbering, approval, file-lifecycle or print file changed.

## 11. Risks and limitations

- **Select height:** the 40 px vs 44 px mismatch with DatePicker is a pending design decision (§2).
- **Date display locale:** customer Create and RFQ date pickers still display dates in the English `PPP` format (no `locale`), while staff forms use Indonesian. This is unchanged to keep behaviour identical; it is a candidate for 13E.
- **Select display text:** the closed Select shows the option *value* (for example "Transfer"), not its label ("Transfer Bank"). This is the existing base-ui behaviour, preserved; showing labels changes screenshots.
- **Full-page a11y scan:** if it times out again in a combined run, split it per page (one test per page) instead of raising the timeout.
- **Manual review:** screen-reader testing and real-device touch testing were not performed; only automated axe and keyboard tests ran.
- **Pre-existing unused imports:** `FieldGroup` (DPB Show) and `FieldError`/`Fragment` (customer Create) were already unused before this checkpoint and are left untouched.

## 12. GO/NO-GO

- **13B.1: GO (local).** All 16 legacy components are removed, every consumer uses a PMS component, there is no regression in visual (64/64) or print (0 px), and every regression suite passes.
- **Production: NO-GO**, unchanged. Development data and the pending 12J migration are untouched; nothing was pushed or deployed.
