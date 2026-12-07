# Audit T2 — `ServiceRequestController` & `Pages/Requests/*` (tidak ada yang dihapus)

## File yang terlibat
| File | Baris | Keterangan |
|---|---|---|
| `app/Http/Controllers/ServiceRequestController.php` | 40 | `index`, `create($type)`, `store` |
| `resources/js/Pages/Requests/Index.jsx` | 82 | daftar "permintaan" lama |
| `resources/js/Pages/Requests/Create.jsx` | 176 | form lama (tool_production, teaching_aid, training, certification) |
| `app/Models/User.php` → `serviceRequests()` | 4 | relasi ke `App\Models\ServiceRequest` |

## Bukti tidak digunakan
1. **Route:** tidak ada di `routes/*.php` (`php artisan route:list` tanpa hasil). Route terakhir dihapus di commit `04a77f6` (2026-07-21, "Core ERP restructure, Customer Inquiries…"), ketika alur diganti Inquiry.
2. **Model & tabel:** `App\Models\ServiceRequest` **tidak ada**, dan tidak ada migrasi `service_requests`. Memanggil controller ini akan langsung error (class/tabel tidak ditemukan).
3. **Referensi:** tidak ada import, link, `route('requests.*')`, test, atau seeder yang merujuk; satu-satunya pemanggil `serviceRequests()` adalah controller ini.
4. **Inertia:** halaman di-resolve lewat `import.meta.glob('./Pages/**/*.jsx')` — kedua file tetap dibundel sebagai chunk lazy, tetapi tidak pernah di-render oleh controller yang terdaftar.
5. **Dokumentasi:** sudah dicatat sebagai tidak ter-route sejak `phase-0-baseline.md`.

## Risiko penghapusan
- **Rendah.** Tidak ada jalur runtime yang mencapai kode ini.
- Satu-satunya dampak: relasi `User::serviceRequests()` ikut dihapus (saat ini sudah rusak karena modelnya tidak ada).
- Proses lama/integrasi eksternal: tidak ditemukan pemanggil di repositori; jika ada sistem luar yang memanggil URL lama, saat ini pun sudah 404.

## Rencana bila disetujui
Hapus 3 file + relasi `serviceRequests()`, jalankan `php artisan test`, build, smoke, dan pastikan `route:list` tidak berubah.
