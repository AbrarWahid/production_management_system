# Fase 7 — Customer Completion, Profile, Print & Legacy Cleanup

## Customer
Quotations/Index & Show, Customer/Invoices, Inquiries/Edit, PurchaseOrders ditulis ulang
(PageHeader bertahap "Langkah 1–4", kartu berstatus + langkah berikutnya, Money/DocNumber/DateText,
ProcessRail/StatusBadge dari `lib/status`). Logika di atas `return` identik (diverifikasi `diff`;
hanya helper badge presentasional diganti StatusBadge). Route, payload, FormData, validasi tidak berubah.

## Profile
Edit + 3 partial: FormSection/FormField, bahasa Indonesia, status "Tersimpan." `role=status`,
hapus akun via ConfirmDialog base-ui (fokus awal ke password, kembali ke pemicu). Logika `useForm` identik.

## Headless UI & legacy
`Transition` (2 partial), `Modal.jsx`, `Dropdown.jsx` dan 10 komponen Breeze lain tanpa importer dihapus
(`ApplicationLogo, Checkbox, DangerButton, Dropdown, InputError, InputLabel, Modal, NavLink,
PrimaryButton, ResponsiveNavLink, SecondaryButton, TextInput`). `@headlessui/react` di-uninstall.

## Dependency
`shadcn` → devDependencies (hanya `@import 'shadcn/tailwind.css'` saat build). `cross-spawn` 7.0.6 → 7.1.2
(critical selesai). Tersisa `minimatch` 11.0.9 (low, dev-only); perbaikan 11.0.10 baru 6 hari (< kebijakan 7 hari).

## Cetak
Toolbar cetak berada di luar dokumen (`print:hidden`) tetapi ikut tertangkap baseline `*.screen.png`
(0 piksel) → tidak diubah. Temuan: tombol "Tutup" cetak Job Sheet menuju route yang tidak ada (lihat risk register T1).
