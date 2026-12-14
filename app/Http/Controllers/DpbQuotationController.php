<?php

namespace App\Http\Controllers;

use App\Models\Inquiry;
use App\Models\Quotation;
use Illuminate\Http\Request;
use App\Support\DecimalColumnParam;
use App\Support\ManualNumberConflict;
use App\Support\OneToOneConflict;
use App\Support\LegacyInvoiceCalculator;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\QueryException;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class DpbQuotationController extends Controller
{
    public function index()
    {
        // Ambil inquiry yang sudah feasible tapi belum punya quotation
        $inquiries = Inquiry::with('customer')
            ->whereIn('feasibility_status', ['feasible_inhouse', 'feasible_outhouse'])
            ->doesntHave('quotation')
            ->latest()
            ->get();

        // Ambil quotation yang sudah dibuat (untuk history)
        $quotations = Quotation::with('inquiry.customer')->latest()->get();

        return Inertia::render('DPB/Quotations/Index', [
            'inquiries' => $inquiries,
            'quotations' => $quotations
        ]);
    }

    public function create(Inquiry $inquiry)
    {
        $inquiry->load('customer');
        $quotationNumber = $this->generateQuotationNumber();

        return Inertia::render('DPB/Quotations/Create', [
            'inquiry' => $inquiry,
            'generatedQuotationNumber' => $quotationNumber
        ]);
    }

    public function store(Request $request, Inquiry $inquiry)
    {
        if ($inquiry->quotation()->exists()) {
            return redirect()->route('dpb.quotations.index')
                ->with('error', 'Quotation untuk Inquiry ini sudah dibuat.');
        }

        $validated = $request->validate([
            'quotation_number' => 'required|string|max:255',
            'products' => 'required|array|min:1',
            'products.*.name' => 'required|string|max:255',
            'products.*.quantity' => 'required|integer|min:1',
            'products.*.material' => 'nullable|string|max:255',
            'products.*.unit_price' => 'required|numeric|min:0',
            'products.*.total_price' => 'required|numeric|min:0',
            'notes' => 'nullable|string',
            'payment_terms' => 'nullable|string',
        ]);

        $validated['products'] = $this->verifiedProducts($validated['products']);
        $totalAmount = collect($validated['products'])->sum('total_price');
        $alreadyCreated = false;
        $missing = false;
        $notFeasible = false;

        // CP12J: quotations_inquiry_id_unique backs up the Inquiry lock above; if it ever fires, the transaction has
        // rolled back and the answer is the existing "already created" response (never retried).
        try {
            $this->guardTotalOverflow($totalAmount, function () use ($inquiry, $validated, $totalAmount, &$alreadyCreated, &$missing, &$notFeasible) {
                DB::transaction(function () use ($inquiry, $validated, $totalAmount, &$alreadyCreated, &$missing, &$notFeasible) {
                    // CP10C: lock the parent Inquiry first and decide on the locked row, not the route-bound
                    // snapshot. This serialises concurrent creations (no second Quotation) and queues behind
                    // the Inquiry destroy (R2), which also locks the Inquiry first. A deleted Inquiry yields a
                    // controlled response instead of an FK violation (23503 → 500).
                    $lockedInquiry = Inquiry::whereKey($inquiry->getKey())->lockForUpdate()->first();

                    if (! $lockedInquiry) {
                        $missing = true;
                        return;
                    }

                    if ($lockedInquiry->quotation()->exists()) {
                        $alreadyCreated = true;
                        return;
                    }

                    // CP11H (E6): only a feasible Inquiry gets a quotation, decided on the locked row (no number allocated otherwise).
                    if (! in_array($lockedInquiry->feasibility_status, ['feasible_inhouse', 'feasible_outhouse'], true)) {
                        $notFeasible = true;
                        return;
                    }

                    // CP11F (E3): the Inquiry lock does not serialise other Inquiries; see createWithFreshNumber.
                    $this->createWithFreshNumber(fn () => $lockedInquiry->quotation()->create([
                        'quotation_number' => $this->availableQuotationNumber($validated['quotation_number']),
                        'products' => $validated['products'],
                        'notes' => $validated['notes'] ?? null,
                        'payment_terms' => $validated['payment_terms'] ?? null,
                        'total_amount' => DecimalColumnParam::fromFloat($totalAmount), // CP6E.2 A2: storage text only
                        'status' => 'pending_customer_approval',
                    ]));
                });
            });
        } catch (QueryException $e) {
            if (! OneToOneConflict::matches($e, 'quotations_inquiry_id_unique')) {
                throw $e;
            }
            $alreadyCreated = true;
        }

        if ($missing) {
            return redirect()->route('dpb.quotations.index')
                ->with('error', 'Inquiry sudah tidak tersedia.');
        }

        if ($alreadyCreated) {
            return redirect()->route('dpb.quotations.index')
                ->with('error', 'Quotation untuk Inquiry ini sudah dibuat.');
        }

        if ($notFeasible) {
            return redirect()->route('dpb.quotations.index')
                ->with('error', 'Quotation hanya dapat dibuat untuk Inquiry yang dinyatakan layak (inhouse atau outhouse).');
        }

        return redirect()->route('dpb.quotations.index')->with('status', 'Quotation berhasil dikirim ke Customer.');
    }

    public function edit(Quotation $quotation)
    {
        if (!in_array($quotation->status, ['pending_customer_approval', 'rejected'])) {
            return redirect()->route('dpb.quotations.index')->with('error', 'Quotation yang sudah disetujui tidak dapat diubah.');
        }

        $quotation->load('inquiry.customer');
        return Inertia::render('DPB/Quotations/Edit', [
            'quotation' => $quotation
        ]);
    }

    public function update(Request $request, Quotation $quotation)
    {
        if (!in_array($quotation->status, ['pending_customer_approval', 'rejected'])) {
            return redirect()->route('dpb.quotations.index')->with('error', 'Quotation yang sudah disetujui tidak dapat diubah.');
        }

        $validated = $request->validate([
            'quotation_number' => 'required|string|max:255|unique:quotations,quotation_number,' . $quotation->id,
            'products' => 'required|array|min:1',
            'products.*.name' => 'required|string|max:255',
            'products.*.quantity' => 'required|integer|min:1',
            'products.*.material' => 'nullable|string|max:255',
            'products.*.unit_price' => 'required|numeric|min:0',
            'products.*.total_price' => 'required|numeric|min:0',
            'notes' => 'nullable|string',
            'payment_terms' => 'nullable|string',
        ]);

        $validated['products'] = $this->verifiedProducts($validated['products']);
        $totalAmount = collect($validated['products'])->sum('total_price');
        $result = null;

        // CP12E: a quotation number taken by another quotation's concurrent edit after validation becomes the same
        // validation error (decided after the 11B locked transaction rolled back); nothing is changed, nothing retried.
        // A regular closure (not fn): $result must be captured by reference.
        ManualNumberConflict::guard(function () use ($quotation, $validated, $totalAmount, &$result) {
            $this->guardTotalOverflow($totalAmount, function () use ($quotation, $validated, $totalAmount, &$result) {
                DB::transaction(function () use ($quotation, $validated, $totalAmount, &$result) {
                    // CP11B: same row lock as customer approval (10B) and destroy (8B); decide on the current row,
                    // never on the route-bound snapshot, so a stale edit form cannot rewrite an approved quotation.
                    $locked = Quotation::whereKey($quotation->getKey())->lockForUpdate()->first();

                    if (! $locked) {
                        $result = 'missing';
                        return;
                    }
                    if (! in_array($locked->status, ['pending_customer_approval', 'rejected'], true) || $locked->purchaseOrder()->exists()) {
                        $result = 'processed';
                        return;
                    }

                    $result = $locked->status === 'rejected' ? 'revised' : 'updated';
                    $locked->update([
                        'quotation_number' => $validated['quotation_number'],
                        'products' => $validated['products'],
                        'notes' => $validated['notes'] ?? null,
                        'payment_terms' => $validated['payment_terms'] ?? null,
                        'total_amount' => DecimalColumnParam::fromFloat($totalAmount), // CP6E.2 A2: storage text only
                        'status' => 'pending_customer_approval',
                        'rejection_reason' => null,
                    ]);
                });
            });
        }, 'quotations', 'quotation_number', 'quotations_quotation_number_unique', 'quotation_number', $validated['quotation_number'], 'unique:quotations,quotation_number,'.$quotation->id);

        $redirect = redirect()->route('dpb.quotations.index');

        return match ($result) {
            'missing' => $redirect->with('error', 'Quotation sudah tidak tersedia.'),
            'processed' => $redirect->with('error', 'Quotation yang sudah disetujui tidak dapat diubah.'),
            'revised' => $redirect->with('status', 'Revisi Quotation berhasil disimpan dan dikirim ulang ke Customer.'),
            default => $redirect->with('status', 'Quotation berhasil diperbarui.'),
        };
    }

    /** CP11F (E3): attempts per request when another Inquiry's quotation committed the same number first. */
    private const NUMBER_ATTEMPTS = 5;

    /** The submitted (pre-generated) number unless it is already taken, then the generator's next number (unchanged rule). */
    private function availableQuotationNumber(string $submitted): string
    {
        return Quotation::where('quotation_number', $submitted)->lockForUpdate()->exists()
            ? $this->generateQuotationNumber(true)
            : $submitted;
    }

    /**
     * Runs one quotation insert (number choice included) in its own savepoint. The unique index on quotation_number
     * arbitrates concurrent creations for different Inquiries: a competing insert waits for the first to commit and
     * then fails. Only that violation is retried; under READ COMMITTED each new statement sees the committed number,
     * so the submitted number now counts as taken and the generator reads the latest one. Other errors are rethrown.
     */
    private function createWithFreshNumber(callable $create): void
    {
        for ($attempt = 1; ; $attempt++) {
            try {
                DB::transaction($create);

                return;
            } catch (QueryException $e) {
                if ($attempt >= self::NUMBER_ATTEMPTS || ! $this->isQuotationNumberConflict($e)) {
                    throw $e;
                }
            }
        }
    }

    private function isQuotationNumberConflict(QueryException $e): bool
    {
        $state = $e->errorInfo[0] ?? null;

        return ($state === '23505' && str_contains($e->getMessage(), '"quotations_quotation_number_unique"'))
            || ($state === '23000' && str_contains($e->getMessage(), 'UNIQUE constraint failed: quotations.quotation_number'));
    }

    private function generateQuotationNumber(bool $lock = false)
    {
        $year = date('y'); // 2 digits year
        $prefix = "Q{$year}";

        $query = Quotation::where('quotation_number', 'like', "{$prefix}.%")
            ->orderBy('id', 'desc');

        if ($lock) {
            $query->lockForUpdate();
        }

        $lastQuotation = $query->first();

        $sequence = 1;
        if ($lastQuotation) {
            $parts = explode('.', $lastQuotation->quotation_number);
            if (count($parts) == 2) {
                $sequence = (int) $parts[1] + 1;
            }
        }

        $paddedSequence = str_pad($sequence, 4, '0', STR_PAD_LEFT);
        return "{$prefix}.{$paddedSequence}";
    }

    public function destroy(Quotation $quotation)
    {
        // CP8B: decide on the locked, current row, not the route-bound snapshot. FOR UPDATE serialises
        // against the customer approval (which locks this row before creating the PO) and against any
        // PO insert (its FK check needs a key-share lock on this row).
        $result = DB::transaction(function () use ($quotation) {
            $locked = Quotation::whereKey($quotation->getKey())->lockForUpdate()->first();

            if (! $locked) {
                return 'missing';
            }
            if (! in_array($locked->status, ['pending_customer_approval', 'rejected'], true) || $locked->purchaseOrder()->exists()) {
                return 'blocked';
            }

            $locked->delete();

            return 'deleted';
        });

        return match ($result) {
            'deleted' => redirect()->route('dpb.quotations.index')->with('status', 'Quotation berhasil dihapus secara permanen.'),
            'missing' => redirect()->route('dpb.quotations.index')->with('error', 'Quotation sudah tidak tersedia.'),
            default => back()->with('error', 'Quotation yang sudah disetujui tidak dapat dihapus.'),
        };
    }

    public function print(Quotation $quotation)
    {
        $quotation->load('inquiry.customer');

        return Inertia::render('Quotations/Print', [
            'quotation' => $quotation
        ]);
    }

    /**
     * The quotation editor always computes total_price = quantity × unit_price (JS doubles). Reject
     * lines whose submitted total differs (exact double equality, as the editor sends the same
     * product), so a crafted request cannot change quotation or invoice totals. Valid input is stored unchanged.
     */
    private function verifiedProducts(array $products): array
    {
        $errors = [];
        foreach ($products as $i => $product) {
            $line = LegacyInvoiceCalculator::number($product['quantity'] ?? null) * LegacyInvoiceCalculator::number($product['unit_price'] ?? null);
            if ($line !== LegacyInvoiceCalculator::number($product['total_price'] ?? null)) {
                $errors["products.$i.total_price"] = 'Total baris harus sama dengan Qty × Harga Satuan. Muat ulang halaman.';
            }
        }
        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        return $products;
    }

    /**
     * CP6E.2: run the quotation write and turn ONLY a numeric overflow of total_amount (SQLSTATE 22003)
     * into a 422. The transaction has already rolled back; any other database error is rethrown.
     */
    private function guardTotalOverflow(int|float $totalAmount, callable $write): void
    {
        try {
            $write();
        } catch (QueryException $e) {
            if (($e->errorInfo[0] ?? null) !== '22003' || ! $this->totalOverflowsColumn($totalAmount)) {
                throw $e;
            }
            throw ValidationException::withMessages(['products' => 'Total quotation melebihi batas yang dapat disimpan.']);
        }
    }

    /** Confirms the overflow is caused by total_amount: PostgreSQL rejects the same parameter for numeric(15,2). */
    private function totalOverflowsColumn(int|float $totalAmount): bool
    {
        try {
            DB::selectOne('select cast(? as numeric(15,2)) as v', [DecimalColumnParam::fromFloat($totalAmount)]);

            return false;
        } catch (QueryException $e) {
            return ($e->errorInfo[0] ?? null) === '22003';
        }
    }
}
