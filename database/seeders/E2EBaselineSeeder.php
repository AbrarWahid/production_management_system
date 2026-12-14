<?php

namespace Database\Seeders;

use App\Models\DeliveryOrder;
use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\JobSheet;
use App\Models\OutboundPo;
use App\Models\PurchaseOrder;
use App\Models\Quotation;
use App\Models\Receipt;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorQuotation;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

/**
 * Deterministic dataset for regression tests and visual baselines.
 *
 * Refuses to run anywhere except an SQLite database in the "testing" or "e2e"
 * environment, so it can never touch the development PostgreSQL database.
 */
class E2EBaselineSeeder extends Seeder
{
    public const SECOND_CUSTOMER_EMAIL = 'pengadaan@mitrapresisi.test';

    public const UNVERIFIED_CUSTOMER_EMAIL = 'belum.verifikasi@polman.test';

    protected Carbon $base;

    public function run(): void
    {
        $this->guard();

        $this->base = Carbon::parse('2026-11-02 08:00:00');

        Model::unguarded(function () {
            $this->seedTestAccounts();

            $customer = User::where('email', 'customer@polman.com')->firstOrFail();
            $customer->forceFill([
                'name' => 'Rahmat Hidayat',
                'phone' => '081234567890',
                'institution' => 'PT Sinar Teknik Mandiri',
                'address' => 'Jl. Soekarno-Hatta No. 112, Bandung 40286',
                'email_verified_at' => $this->base,
            ])->save();

            User::query()->whereNull('email_verified_at')->update(['email_verified_at' => $this->base]);

            $second = User::create([
                'name' => 'Siti Nurhaliza',
                'email' => self::SECOND_CUSTOMER_EMAIL,
                'password' => Hash::make('password'),
                'role' => User::ROLE_CUSTOMER,
                'phone' => '082198765432',
                'institution' => 'CV Mitra Presisi',
                'address' => 'Jl. Cibaduyut Raya No. 8, Bandung 40236',
                'email_verified_at' => $this->base,
            ]);

            User::create([
                'name' => 'Pelanggan Baru',
                'email' => self::UNVERIFIED_CUSTOMER_EMAIL,
                'password' => Hash::make('password'),
                'role' => User::ROLE_CUSTOMER,
            ]);

            $vendorA = Vendor::create(['name' => 'CV Logam Jaya Abadi', 'email' => 'sales@logamjaya.test', 'phone' => '0227301122', 'address' => 'Kawasan Industri Cimareme, Bandung Barat']);
            $vendorB = Vendor::create(['name' => 'PT Presisi Teknik Nusantara', 'email' => 'order@presisiteknik.test', 'phone' => '0215900331', 'address' => 'Jl. Raya Bekasi KM 21, Jakarta Timur']);

            $this->seedPipeline($customer, $vendorA, $vendorB);
            $this->seedSecondCustomer($second);
        });
    }

    /**
     * The nine role accounts the E2E fixtures, storage states and feature tests log in with. Created here (not by
     * RoleSeeder, which is for local demo accounts with an operator-chosen password) and only after guard() has
     * proven this is an isolated SQLite testing/e2e database, so the fixed test password never reaches a shared or
     * production database.
     */
    protected function seedTestAccounts(): void
    {
        $accounts = [
            ['Customer', 'customer@polman.com', User::ROLE_CUSTOMER],
            ['Staff DPB', 'staff.dpb@polman.com', User::ROLE_STAFF_DPB],
            ['Ketua DPB', 'ketua.dpb@polman.com', User::ROLE_KETUA_DPB],
            ['Staff PPC Jurusan', 'staff.ppc@polman.com', User::ROLE_STAFF_PPC],
            ['Ketua PPC Jurusan', 'ketua.ppc@polman.com', User::ROLE_KETUA_PPC],
            ['Staff UPT Logistik', 'staff.logistik@polman.com', User::ROLE_STAFF_LOGISTIK],
            ['Ketua UPT Logistik', 'ketua.logistik@polman.com', User::ROLE_KETUA_LOGISTIK],
            ['Staff Finance', 'staff.finance@polman.com', User::ROLE_STAFF_FINANCE],
            ['Ketua Finance', 'ketua.finance@polman.com', User::ROLE_KETUA_FINANCE],
        ];

        foreach ($accounts as [$name, $email, $role]) {
            User::updateOrCreate(['email' => $email], ['name' => $name, 'password' => Hash::make('password'), 'role' => $role]);
        }
    }

    protected function guard(): void
    {
        $connection = DB::connection();
        $database = (string) $connection->getConfig('database');

        $isSafe = $connection->getDriverName() === 'sqlite'
            && app()->environment(['testing', 'e2e'])
            && ($database === ':memory:' || str_ends_with($database, 'e2e.sqlite'));

        if (! $isSafe) {
            throw new RuntimeException('E2EBaselineSeeder hanya boleh dijalankan pada database SQLite testing/e2e.');
        }
    }

    protected function at(int $day, int $hour = 0): Carbon
    {
        return $this->base->copy()->addDays($day)->addHours($hour);
    }

    private function seedPipeline(User $customer, Vendor $vendorA, Vendor $vendorB): void
    {
        $this->inquiry($customer, 1, 'Produksi Rekayasa', 'pending', [
            'nama_barang' => 'Bracket Dudukan Motor Konveyor',
            'jumlah' => '24', 'berat' => '1.8', 'target_delivery' => '2027-01-15',
            'terms_of_payment' => 'Transfer',
            'keterangan' => 'Material SS400, finishing powder coating hitam doff.',
        ]);

        $this->inquiry($customer, 2, 'Konsultasi', 'pending', [
            'pemesan' => 'Rahmat Hidayat', 'kontak' => '081234567890',
            'tanggal_pelaksanaan' => '2027-01-08',
            'terms_of_reference' => 'Kajian tata letak lini perakitan dan rekomendasi jig.',
            'terms_of_payment' => 'Transfer',
            'descriptions' => [['judul' => 'Ruang lingkup', 'deskripsi' => 'Audit layout lini perakitan panel listrik.']],
        ]);

        $this->inquiry($customer, 3, 'Produksi Rekayasa', 'rejected', [
            'nama_barang' => 'Rangka Mesin Press Hidrolik 200 Ton',
            'jumlah' => '1', 'berat' => '4200', 'target_delivery' => '2026-12-20',
            'terms_of_payment' => 'Transfer',
        ], sifat: 'Normal', jenis: 'Baru', dasar: 'Gambar kerja');

        $this->inquiry($customer, 4, 'Produksi Rekayasa', 'feasible_inhouse', [
            'nama_barang' => 'Poros Transmisi Gearbox',
            'jumlah' => '12', 'berat' => '3.4', 'target_delivery' => '2027-01-20',
            'terms_of_payment' => 'Transfer',
        ]);

        $inq = $this->inquiry($customer, 5, 'Produksi Rekayasa', 'feasible_inhouse', [
            'nama_barang' => 'Housing Bearing UCP 205', 'jumlah' => '40', 'berat' => '1.2',
            'target_delivery' => '2027-01-25', 'terms_of_payment' => 'Transfer',
        ]);
        $this->quotation($inq, 1, 'pending_customer_approval', 'Housing Bearing UCP 205', 40, 185000);

        $inq = $this->inquiry($customer, 6, 'Pelatihan', 'feasible_inhouse', [
            'pemesan' => 'Rahmat Hidayat', 'kontak' => '081234567890',
            'tanggal_pelaksanaan' => '2027-02-02',
            'terms_of_reference' => 'Pelatihan pemrograman CNC milling untuk 10 operator.',
            'terms_of_payment' => 'Transfer',
        ]);
        $this->quotation($inq, 2, 'rejected', 'Pelatihan CNC Milling (10 peserta)', 1, 27500000,
            rejection: 'Anggaran pelatihan tahun ini belum disetujui, mohon revisi durasi menjadi 3 hari.');

        $inq = $this->inquiry($customer, 7, 'Produksi Rekayasa', 'feasible_inhouse', [
            'nama_barang' => 'Pin Guide Mold Injeksi', 'jumlah' => '60', 'berat' => '0.3',
            'target_delivery' => '2027-01-10', 'terms_of_payment' => 'Transfer',
        ]);
        $q = $this->quotation($inq, 3, 'approved', 'Pin Guide Mold Injeksi', 60, 95000);
        $this->purchaseOrder($q, 'PO/STM/2026/0107', 7);

        $this->chain($customer, 8, 'feasible_inhouse', 'Roda Gigi Lurus Modul 2', 30, 210000, jobStatus: 'pending');
        $this->chain($customer, 9, 'feasible_inhouse', 'Sprocket Rantai RS60', 16, 345000, jobStatus: 'in_progress');
        $this->chain($customer, 10, 'feasible_inhouse', 'Coupling Flexible FCL 125', 10, 560000, jobStatus: 'completed');

        $this->chain($customer, 11, 'feasible_outhouse', 'Plat Laser Cutting SPCC 2mm', 200, 42000, jobStatus: 'pending', vendor: $vendorA);
        $js = $this->chain($customer, 12, 'feasible_outhouse', 'Komponen Bubut CNC Aluminium 6061', 80, 76000, jobStatus: 'in_progress', vendor: $vendorB);
        $this->outboundPo($js, $vendorB, 1, 'pending', 4560000, 'unpaid', 12);

        $js = $this->chain($customer, 13, 'feasible_outhouse', 'Perlakuan Panas Hardening Pisau Potong', 50, 125000, jobStatus: 'completed', vendor: $vendorA);
        $this->outboundPo($js, $vendorA, 2, 'completed', 4250000, 'unpaid', 13);
        $this->deliveryOrder($js, 1, 13);

        $js = $this->chain($customer, 14, 'feasible_inhouse', 'Base Plate Jig Las', 8, 1450000, jobStatus: 'completed');
        $this->deliveryOrder($js, 2, 14);
        $this->invoice($js, 1, 'unpaid', 14, downPayment: 3480000);

        $js = $this->chain($customer, 15, 'feasible_inhouse', 'Shaft Pompa Sentrifugal', 6, 980000, jobStatus: 'completed');
        $this->deliveryOrder($js, 3, 15);
        $this->invoice($js, 2, 'pending_verification', 15);

        $js = $this->chain($customer, 16, 'feasible_inhouse', 'Bushing Perunggu Mesin Press', 20, 265000, jobStatus: 'completed');
        $this->deliveryOrder($js, 4, 16);
        $invoice = $this->invoice($js, 3, 'paid', 16);
        $this->receipt($invoice, 16, 'Lima juta delapan ratus delapan puluh tiga ribu rupiah');
    }

    private function seedSecondCustomer(User $second): void
    {
        $inq = $this->inquiry($second, 17, 'Produksi Rekayasa', 'feasible_inhouse', [
            'nama_barang' => 'Cetakan Sol Sepatu Aluminium', 'jumlah' => '4', 'berat' => '12',
            'target_delivery' => '2027-02-10', 'terms_of_payment' => 'Transfer',
        ]);
        $this->quotation($inq, 4, 'pending_customer_approval', 'Cetakan Sol Sepatu Aluminium', 4, 8750000);

        $js = $this->chain($second, 18, 'feasible_inhouse', 'Dies Punching Plat Sepatu', 2, 6400000, jobStatus: 'completed');
        $this->deliveryOrder($js, 5, 18);
        $invoice = $this->invoice($js, 4, 'paid', 18);
        $this->receipt($invoice, 18, 'Empat belas juta dua ratus delapan ribu rupiah');
    }

    protected function inquiry(User $customer, int $seq, string $type, string $feasibility, array $details, ?string $sifat = null, ?string $jenis = null, ?string $dasar = null): Inquiry
    {
        $processed = $feasibility !== 'pending';
        $isSpecial = in_array($type, ['Konsultasi', 'Pelatihan'], true);

        return Inquiry::create([
            'customer_id' => $customer->id,
            'document_number' => sprintf('RFQ26.%04d', $seq),
            'request_type' => $type,
            'description' => $type === 'Produksi Rekayasa' ? ($details['nama_barang'] ?? '') : ($details['pemesan'] ?? ''),
            'details' => $details,
            'feasibility_status' => $feasibility,
            'sifat_pesanan' => $processed ? ($sifat ?? 'Normal') : null,
            'jenis_pesanan' => $processed && ! $isSpecial ? ($jenis ?? 'Baru') : null,
            'dasar_pesanan' => $processed && ! $isSpecial ? ($dasar ?? 'Contoh barang jadi') : null,
            'status_gambar_kerja' => $dasar === 'Gambar kerja' ? 'Ada' : null,
            'no_gambar' => $dasar === 'Gambar kerja' ? 'GK-2026-031' : null,
            'contoh_benda_jadi' => $processed && ! $isSpecial && $dasar !== 'Gambar kerja' ? 'Ada' : null,
            'created_at' => $this->at($seq),
            'updated_at' => $this->at($seq, 2),
        ]);
    }

    protected function quotation(Inquiry $inquiry, int $seq, string $status, string $item, int $qty, int $unitPrice, ?string $rejection = null): Quotation
    {
        return Quotation::create([
            'inquiry_id' => $inquiry->id,
            'quotation_number' => sprintf('Q26.%04d', $seq),
            'products' => [[
                'name' => $item,
                'quantity' => $qty,
                'material' => $inquiry->request_type === 'Produksi Rekayasa' ? 'S45C' : null,
                'unit_price' => $unitPrice,
                'total_price' => $qty * $unitPrice,
            ]],
            'notes' => 'Harga belum termasuk PPN 11%. Waktu pengerjaan dihitung sejak PO diterima.',
            'payment_terms' => 'DP 30%, pelunasan 70% setelah barang diterima.',
            'total_amount' => $qty * $unitPrice,
            'status' => $status,
            'rejection_reason' => $rejection,
            'created_at' => $this->at($this->dayOf($inquiry), 4),
            'updated_at' => $this->at($this->dayOf($inquiry), 5),
        ]);
    }

    protected function dayOf(Inquiry $inquiry): int
    {
        return (int) round($this->base->diffInDays($inquiry->created_at));
    }

    protected function purchaseOrder(Quotation $quotation, string $number, int $day): PurchaseOrder
    {
        return PurchaseOrder::create([
            'quotation_id' => $quotation->id,
            'po_number' => $number,
            'issued_date' => $this->at($day, 6)->toDateString(),
            'created_at' => $this->at($day, 6),
            'updated_at' => $this->at($day, 6),
        ]);
    }

    protected function chain(User $customer, int $seq, string $feasibility, string $item, int $qty, int $unitPrice, string $jobStatus, ?Vendor $vendor = null): JobSheet
    {
        $inquiry = $this->inquiry($customer, $seq, 'Produksi Rekayasa', $feasibility, [
            'nama_barang' => $item, 'jumlah' => (string) $qty, 'berat' => '2.5',
            'target_delivery' => '2027-01-30', 'terms_of_payment' => 'Transfer',
        ]);

        if ($vendor) {
            VendorQuotation::create(['inquiry_id' => $inquiry->id, 'vendor_id' => $vendor->id, 'created_at' => $this->at($seq, 3), 'updated_at' => $this->at($seq, 3)]);
        }

        $quotation = $this->quotation($inquiry, 100 + $seq, 'approved', $item, $qty, $unitPrice);
        $po = $this->purchaseOrder($quotation, sprintf('PO/STM/2026/%04d', 100 + $seq), $seq);

        return JobSheet::create([
            'po_id' => $po->id,
            'job_sheet_number' => sprintf('PO26.0.%04d', $seq),
            'execution_type' => str_replace('feasible_', '', $feasibility),
            'status' => $jobStatus,
            'pic' => 'Ir. Budi Santoso',
            'delivery_date' => '2027-01-30',
            'details' => 'Toleransi umum ISO 2768-m. Lakukan inspeksi dimensi 100% sebelum pengiriman.',
            'created_at' => $this->at($seq, 8),
            'updated_at' => $this->at($seq, 9),
        ]);
    }

    protected function outboundPo(JobSheet $jobSheet, Vendor $vendor, int $seq, string $status, int $amount, string $paymentStatus, int $day): OutboundPo
    {
        return OutboundPo::create([
            'job_sheet_id' => $jobSheet->id,
            'vendor_id' => $vendor->id,
            'po_number' => sprintf('VPO26.%04d', $seq),
            'status' => $status,
            'amount' => $amount,
            'payment_status' => $paymentStatus,
            'created_at' => $this->at($day, 10),
            'updated_at' => $this->at($day, 11),
        ]);
    }

    protected function deliveryOrder(JobSheet $jobSheet, int $seq, int $day): DeliveryOrder
    {
        return DeliveryOrder::create([
            'job_sheet_id' => $jobSheet->id,
            'do_number' => sprintf('DO26.%04d', $seq),
            'delivery_date' => $this->at($day + 1)->toDateString(),
            'status' => 'delivered',
            'quantity' => '1 lot',
            'description' => 'Barang hasil produksi sesuai Job Sheet '.$jobSheet->job_sheet_number,
            'forwarding_instructions' => 'Kirim ke gudang penerimaan, hubungi PIC sebelum tiba.',
            'created_at' => $this->at($day, 12),
            'updated_at' => $this->at($day, 12),
        ]);
    }

    protected function invoice(JobSheet $jobSheet, int $seq, string $status, int $day, int $downPayment = 0): Invoice
    {
        $products = $jobSheet->purchaseOrder->quotation->products;
        $subTotal = (int) collect($products)->sum('total_price');
        $dpp = round(($subTotal - $downPayment) * 11 / 12, 2);
        $ppn = round($dpp * 0.12, 2);

        return Invoice::create([
            'job_sheet_id' => $jobSheet->id,
            'invoice_number' => sprintf('Inv-26.11.%04d', $seq),
            'up' => 'Bagian Keuangan',
            'date' => $this->at($day, 13)->toDateString(),
            'due_date' => $this->at($day + 14)->toDateString(),
            'products' => $products,
            'sub_total' => $subTotal,
            'down_payment' => $downPayment,
            'discount' => 0,
            'dpp' => $dpp,
            'tax_ppn' => $ppn,
            'shipping_cost' => 0,
            'grand_total' => $subTotal - $downPayment + $ppn,
            'amount' => $subTotal - $downPayment + $ppn,
            'remarks' => 'Pembayaran melalui transfer ke rekening BLU Polman Bandung.',
            'status' => $status,
            'payment_method_preference' => 'Transfer',
            'created_at' => $this->at($day, 13),
            'updated_at' => $this->at($day, 14),
        ]);
    }

    protected function receipt(Invoice $invoice, int $day, string $amountText): Receipt
    {
        return Receipt::create([
            'invoice_id' => $invoice->id,
            'received_from' => $invoice->jobSheet->purchaseOrder->quotation->inquiry->customer->institution,
            'amount_text' => $amountText,
            'payment_for' => "Pelunasan 100%\n".collect($invoice->products)->sum('quantity').' pcs',
            'payment_method' => 'Transfer',
            'amount' => $invoice->grand_total,
            'created_at' => $this->at($day + 2),
            'updated_at' => $this->at($day + 2),
        ]);
    }
}
