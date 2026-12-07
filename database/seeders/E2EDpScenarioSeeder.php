<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * Adds two invoices awaiting DP verification for the second customer and one quotation
 * awaiting approval for the main customer (customer rejection path). Run only by the
 * Playwright "mutation" project (after every snapshot suite) on the isolated E2E SQLite
 * database; the same guard as E2EBaselineSeeder refuses any other connection.
 */
class E2EDpScenarioSeeder extends E2EBaselineSeeder
{
    public function run(): void
    {
        $this->guard();
        $this->base = Carbon::parse('2026-11-02 08:00:00');

        Model::unguarded(function () {
            $second = User::where('email', self::SECOND_CUSTOMER_EMAIL)->firstOrFail();

            foreach ([[19, 5, 'Mata Pisau Slitter Baja HSS', 6, 1250000], [20, 6, 'Nozzle Injeksi Kuningan', 25, 180000]] as [$seq, $invoiceSeq, $item, $qty, $price]) {
                $jobSheet = $this->chain($second, $seq, 'feasible_inhouse', $item, $qty, $price, jobStatus: 'completed');
                $this->deliveryOrder($jobSheet, $invoiceSeq + 1, $seq);
                $downPayment = (int) round($qty * $price * 0.3);
                $this->invoice($jobSheet, $invoiceSeq, 'pending_dp_verification', $seq, downPayment: $downPayment)
                    ->forceFill(['dp_proof_path' => "payment_proofs/e2e-dp-{$invoiceSeq}.pdf"])
                    ->save();
            }

            $customer = User::where('email', 'customer@polman.com')->firstOrFail();
            $inquiry = $this->inquiry($customer, 21, 'Produksi Rekayasa', 'feasible_inhouse', [
                'nama_barang' => 'Pulley Timing Belt HTD 5M', 'jumlah' => '15', 'berat' => '0.8',
                'target_delivery' => '2027-02-15', 'terms_of_payment' => 'Transfer',
            ]);
            $this->quotation($inquiry, 21, 'pending_customer_approval', 'Pulley Timing Belt HTD 5M', 15, 240000);
        });
    }
}
