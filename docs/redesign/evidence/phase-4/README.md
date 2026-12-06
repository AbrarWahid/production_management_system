# Bukti perbandingan Fase 3 → Fase 4 (Landing, RFQ, Auth)

Kiri = baseline Fase 3, kanan = Fase 4. Hanya 10 baseline publik yang berubah; 50 baseline halaman aplikasi identik. `tablet-*.webp` = tangkapan 768 px.

| Viewport | Halaman | Ukuran lama | Ukuran baru | Piksel berubah |
|---|---|---|---|---|
| desktop | `publik-auth-confirm-password` | 1440×900 | 1440×900 | 95.1% |
| desktop | `publik-auth-verify-email` | 1440×900 | 1440×900 | 94.8% |
| desktop | `publik-auth-forgot-password` | 1440×900 | 1440×900 | 94.9% |
| desktop | `publik-auth-login` | 1440×900 | 1440×900 | 95.5% |
| mobile | `publik-auth-login` | 390×844 | 390×844 | 17.0% |
| desktop | `publik-auth-register` | 1440×900 | 1440×900 | 95.4% |
| desktop | `publik-auth-reset-password` | 1440×900 | 1440×900 | 94.9% |
| desktop | `publik-landing` | 1440×2803 | 1440×3758 | 39.4% |
| mobile | `publik-landing` | 595×4939 | 390×5832 | 28.0% |
| desktop | `publik-landing-rfq-modal` | 1440×900 | 1440×900 | 24.2% |

Catatan: Landing mobile lama berukuran 595 px lebar (overflow horizontal sejak Fase 0); kini 390 px.
