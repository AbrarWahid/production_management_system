<?php

use App\Http\Controllers\ProfileController;
use App\Http\Controllers\InquiryController;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    return Inertia::render('Landing');
})->name('landing');

Route::post('/public-inquiry', [\App\Http\Controllers\PublicInquiryController::class, 'store'])->middleware('throttle:10,1')->name('public-inquiry.store');

Route::get('/dashboard', function () {
    $role = auth()->user()->role;
    $stats = null;

    if (in_array($role, [\App\Models\User::ROLE_STAFF_DPB, \App\Models\User::ROLE_KETUA_DPB])) {
        $stats = [
            'total_inquiries' => \App\Models\Inquiry::whereYear('created_at', now()->year)
                ->whereMonth('created_at', now()->month)
                ->count(),
            'active_quotations' => \App\Models\Quotation::where('status', 'pending_customer_approval')->count(),
            'pending_pos' => \App\Models\PurchaseOrder::doesntHave('jobSheet')->count(),
            'active_job_sheets' => \App\Models\JobSheet::whereIn('status', ['pending', 'in_progress'])->count(),
        ];
    } elseif (in_array($role, [\App\Models\User::ROLE_STAFF_PPC, \App\Models\User::ROLE_KETUA_PPC])) {
        $stats = [
            'ppc_pending' => \App\Models\JobSheet::where('execution_type', 'inhouse')->where('status', 'pending')->count(),
            'ppc_in_progress' => \App\Models\JobSheet::where('execution_type', 'inhouse')->where('status', 'in_progress')->count(),
            'ppc_completed' => \App\Models\JobSheet::where('execution_type', 'inhouse')->where('status', 'completed')->count(),
        ];
    } elseif (in_array($role, [\App\Models\User::ROLE_STAFF_LOGISTIK, \App\Models\User::ROLE_KETUA_LOGISTIK])) {
        $stats = [
            'logistik_pending_vendor_pos' => \App\Models\JobSheet::where('execution_type', 'outhouse')->doesntHave('outboundPo')->count(),
            'logistik_active_vendor_pos' => \App\Models\OutboundPo::where('status', 'pending')->count(),
            'logistik_ready_for_do' => \App\Models\JobSheet::where('status', 'completed')->doesntHave('deliveryOrder')->count(),
            'logistik_completed_dos' => \App\Models\DeliveryOrder::count(),
        ];
    } elseif (in_array($role, [\App\Models\User::ROLE_STAFF_FINANCE, \App\Models\User::ROLE_KETUA_FINANCE])) {
        $stats = [
            'finance_pending_invoices' => \App\Models\JobSheet::whereHas('deliveryOrder')->doesntHave('invoice')->count(),
            'finance_pending_verification' => \App\Models\Invoice::where('status', 'pending_verification')->count(),
            'finance_unpaid_invoices' => \App\Models\Invoice::where('status', '!=', 'paid')->count(),
            'finance_unpaid_vendors' => \App\Models\OutboundPo::where('status', 'completed')->where('payment_status', 'unpaid')->count(),
        ];
    }

    return Inertia::render('Dashboard', [
        'stats' => $stats,
    ]);
})->middleware(['auth', 'verified'])->name('dashboard');

Route::middleware('auth')->group(function () {
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    // Shared Print Routes
    Route::get('/delivery-orders/{delivery_order}/print', [\App\Http\Controllers\LogistikDeliveryOrderController::class, 'print'])->name('delivery-orders.print');
    Route::get('/receipts/{receipt}/print', [\App\Http\Controllers\FinanceReceiptController::class, 'print'])->name('receipts.print');
    Route::get('/invoices/{invoice}/print', [\App\Http\Controllers\FinanceInvoiceController::class, 'print'])->name('invoices.print');

    // Phase 11 (B-1): authorized file delivery (record + kind; access rules in SecureFileController).
    Route::get('/files/inquiries/{inquiry}/attachment', [\App\Http\Controllers\SecureFileController::class, 'inquiryAttachment'])->name('files.inquiry-attachment');
    Route::get('/files/purchase-orders/{purchase_order}/document', [\App\Http\Controllers\SecureFileController::class, 'purchaseOrderDocument'])->name('files.purchase-order-document');
    Route::get('/files/invoices/{invoice}/{kind}', [\App\Http\Controllers\SecureFileController::class, 'invoiceProof'])->whereIn('kind', ['dp-proof', 'payment-proof'])->name('files.invoice-proof');

    // Customer
    Route::middleware('role:' . \App\Models\User::ROLE_CUSTOMER)->group(function () {
        // Inquiries
        Route::get('/inquiries', [InquiryController::class, 'index'])->name('inquiries.index');
        Route::get('/inquiries/create', [InquiryController::class, 'create'])->name('inquiries.create');
        Route::post('/inquiries', [InquiryController::class, 'store'])->name('inquiries.store');
        Route::get('/inquiries/{inquiry}/edit', [InquiryController::class, 'edit'])->name('inquiries.edit');
        Route::patch('/inquiries/{inquiry}', [InquiryController::class, 'update'])->name('inquiries.update');

        // Quotations
        Route::get('/quotations', [\App\Http\Controllers\CustomerQuotationController::class, 'index'])->name('quotations.index');
        Route::get('/quotations/{quotation}', [\App\Http\Controllers\CustomerQuotationController::class, 'show'])->name('quotations.show');
        Route::get('/quotations/{quotation}/print', [\App\Http\Controllers\CustomerQuotationController::class, 'print'])->name('quotations.print');
        Route::post('/quotations/{quotation}/status', [\App\Http\Controllers\CustomerQuotationController::class, 'updateStatus'])->name('quotations.status');

        // Purchase Orders
        Route::get('/purchase-orders', [\App\Http\Controllers\PurchaseOrderController::class, 'index'])->name('purchase-orders.index');

        // Invoices
        Route::get('/customer/invoices', [\App\Http\Controllers\CustomerInvoiceController::class, 'index'])->name('customer.invoices.index');
        Route::post('/customer/invoices/{invoice}/pay', [\App\Http\Controllers\CustomerInvoiceController::class, 'pay'])->name('customer.invoices.pay');
    });

    // Division Routes (PPC)
    Route::middleware('role:' . \App\Models\User::ROLE_STAFF_PPC . ',' . \App\Models\User::ROLE_KETUA_PPC)->prefix('ppc')->name('ppc.')->group(function () {
        // Read-only routes (accessible by Staff & Ketua PPC)
        Route::get('/job-sheets', [\App\Http\Controllers\PpcJobSheetController::class, 'index'])->name('job-sheets.index');
        Route::get('/job-sheets/{job_sheet}/print', [\App\Http\Controllers\PpcJobSheetController::class, 'print'])->name('job-sheets.print');

        // Action routes (accessible ONLY by Staff PPC)
        Route::middleware('role:' . \App\Models\User::ROLE_STAFF_PPC)->group(function () {
            Route::patch('/job-sheets/{job_sheet}/status', [\App\Http\Controllers\PpcJobSheetController::class, 'updateStatus'])->name('job-sheets.status');
        });
    });

    // Purchaser Routes (Logistik)
    Route::middleware('role:' . \App\Models\User::ROLE_STAFF_LOGISTIK . ',' . \App\Models\User::ROLE_KETUA_LOGISTIK)->prefix('logistik')->name('logistik.')->group(function () {
        // Read-only routes (accessible by Staff & Ketua Logistik)
        Route::get('/outbound-pos', [\App\Http\Controllers\LogistikOutboundPoController::class, 'index'])->name('outbound-pos.index');
        Route::get('/delivery-orders', [\App\Http\Controllers\LogistikDeliveryOrderController::class, 'index'])->name('delivery-orders.index');

        // Action routes (accessible ONLY by Staff Logistik)
        Route::middleware('role:' . \App\Models\User::ROLE_STAFF_LOGISTIK)->group(function () {
            Route::get('/outbound-pos/{job_sheet}/create', [\App\Http\Controllers\LogistikOutboundPoController::class, 'create'])->name('outbound-pos.create');
            Route::post('/outbound-pos/{job_sheet}', [\App\Http\Controllers\LogistikOutboundPoController::class, 'store'])->name('outbound-pos.store');
            Route::get('/outbound-pos/{outbound_po}/edit', [\App\Http\Controllers\LogistikOutboundPoController::class, 'edit'])->name('outbound-pos.edit');
            Route::patch('/outbound-pos/{outbound_po}', [\App\Http\Controllers\LogistikOutboundPoController::class, 'update'])->name('outbound-pos.update');
            Route::patch('/outbound-pos/{outbound_po}/status', [\App\Http\Controllers\LogistikOutboundPoController::class, 'updateStatus'])->name('outbound-pos.status');

            // Delivery Orders (Pengiriman)
            Route::get('/delivery-orders/{job_sheet}/create', [\App\Http\Controllers\LogistikDeliveryOrderController::class, 'create'])->name('delivery-orders.create');
            Route::post('/delivery-orders/{job_sheet}', [\App\Http\Controllers\LogistikDeliveryOrderController::class, 'store'])->name('delivery-orders.store');
            Route::get('/delivery-orders/{delivery_order}/edit', [\App\Http\Controllers\LogistikDeliveryOrderController::class, 'edit'])->name('delivery-orders.edit');
            Route::patch('/delivery-orders/{delivery_order}', [\App\Http\Controllers\LogistikDeliveryOrderController::class, 'update'])->name('delivery-orders.update');
        });
    });

    // Finance Routes
    Route::middleware('role:' . \App\Models\User::ROLE_STAFF_FINANCE . ',' . \App\Models\User::ROLE_KETUA_FINANCE)->prefix('finance')->name('finance.')->group(function () {
        // Read-only routes (accessible by Staff & Ketua Finance)
        Route::get('/invoices', [\App\Http\Controllers\FinanceInvoiceController::class, 'index'])->name('invoices.index');
        Route::get('/receipts', [\App\Http\Controllers\FinanceReceiptController::class, 'index'])->name('receipts.index');
        Route::get('/vendor-payments', [\App\Http\Controllers\FinanceVendorPaymentController::class, 'index'])->name('vendor-payments.index');

        // Action routes (accessible ONLY by Staff Finance)
        Route::middleware('role:' . \App\Models\User::ROLE_STAFF_FINANCE)->group(function () {
            Route::get('/invoices/{job_sheet}/create', [\App\Http\Controllers\FinanceInvoiceController::class, 'create'])->name('invoices.create');
            Route::post('/invoices/{job_sheet}', [\App\Http\Controllers\FinanceInvoiceController::class, 'store'])->name('invoices.store');
            
            Route::get('/receipts/{invoice}/create', [\App\Http\Controllers\FinanceReceiptController::class, 'create'])->name('receipts.create');
            Route::post('/receipts/{invoice}', [\App\Http\Controllers\FinanceReceiptController::class, 'store'])->name('receipts.store');
            Route::post('/receipts/{invoice}/approve-dp', [\App\Http\Controllers\FinanceReceiptController::class, 'approveDp'])->name('receipts.approve-dp');
            Route::post('/receipts/{invoice}/reject', [\App\Http\Controllers\FinanceReceiptController::class, 'reject'])->name('receipts.reject');
            Route::patch('/vendor-payments/{outbound_po}/pay', [\App\Http\Controllers\FinanceVendorPaymentController::class, 'pay'])->name('vendor-payments.pay');
        });
    });

    // UPM Routes (DPB)
    Route::middleware('role:' . \App\Models\User::ROLE_STAFF_DPB . ',' . \App\Models\User::ROLE_KETUA_DPB)->prefix('dpb')->name('dpb.')->group(function () {
        // Read-only routes (accessible by Staff & Ketua)
        Route::get('/inquiries', [\App\Http\Controllers\DpbInquiryController::class, 'index'])->name('inquiries.index');
        Route::get('/inquiries/{inquiry}', [\App\Http\Controllers\DpbInquiryController::class, 'show'])->name('inquiries.show');
        Route::get('/quotations', [\App\Http\Controllers\DpbQuotationController::class, 'index'])->name('quotations.index');
        Route::get('/quotations/{quotation}/print', [\App\Http\Controllers\DpbQuotationController::class, 'print'])->name('quotations.print');
        Route::get('/job-sheets', [\App\Http\Controllers\DpbJobSheetController::class, 'index'])->name('job-sheets.index');

        // Action routes (accessible ONLY by Staff)
        Route::middleware('role:' . \App\Models\User::ROLE_STAFF_DPB)->group(function () {
            Route::patch('/inquiries/{inquiry}/feasibility', [\App\Http\Controllers\DpbInquiryController::class, 'updateFeasibility'])->name('inquiries.feasibility');
            Route::delete('/inquiries/{inquiry}', [\App\Http\Controllers\DpbInquiryController::class, 'destroy'])->name('inquiries.destroy');
            
            Route::get('/quotations/{inquiry}/create', [\App\Http\Controllers\DpbQuotationController::class, 'create'])->name('quotations.create');
            Route::post('/quotations/{inquiry}', [\App\Http\Controllers\DpbQuotationController::class, 'store'])->name('quotations.store');
            Route::get('/quotations/{quotation}/edit', [\App\Http\Controllers\DpbQuotationController::class, 'edit'])->name('quotations.edit');
            Route::patch('/quotations/{quotation}', [\App\Http\Controllers\DpbQuotationController::class, 'update'])->name('quotations.update');
            Route::delete('/quotations/{quotation}', [\App\Http\Controllers\DpbQuotationController::class, 'destroy'])->name('quotations.destroy');
            
            Route::get('/job-sheets/{purchase_order}/create', [\App\Http\Controllers\DpbJobSheetController::class, 'create'])->name('job-sheets.create');
            Route::post('/job-sheets/{purchase_order}', [\App\Http\Controllers\DpbJobSheetController::class, 'store'])->name('job-sheets.store');
            Route::get('/job-sheets/{job_sheet}/edit', [\App\Http\Controllers\DpbJobSheetController::class, 'edit'])->name('job-sheets.edit');
            Route::patch('/job-sheets/{job_sheet}', [\App\Http\Controllers\DpbJobSheetController::class, 'update'])->name('job-sheets.update');
            Route::delete('/job-sheets/{job_sheet}', [\App\Http\Controllers\DpbJobSheetController::class, 'destroy'])->name('job-sheets.destroy');
        });
    });
});

if (\App\Support\InternalTools::enabled()) {
    Route::middleware(['auth', 'role:' . implode(',', \App\Support\InternalTools::ROLES)])
        ->get('/_design-system', function () {
            abort_unless(\App\Support\InternalTools::enabled(), 404);

            return Inertia::render('Internal/DesignSystem');
        })
        ->name('design-system');
}

require __DIR__.'/auth.php';
