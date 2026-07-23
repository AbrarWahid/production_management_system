<?php

use App\Http\Controllers\ProfileController;
use App\Http\Controllers\InquiryController;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function () {
    return redirect()->route('login');
});

Route::get('/dashboard', function () {
    return Inertia::render('Dashboard');
})->middleware(['auth', 'verified'])->name('dashboard');

Route::middleware('auth')->group(function () {
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    // Inquiries
    Route::get('/inquiries', [InquiryController::class, 'index'])->name('inquiries.index');
    Route::get('/inquiries/create', [InquiryController::class, 'create'])->name('inquiries.create');
    Route::post('/inquiries', [InquiryController::class, 'store'])->name('inquiries.store');

    // Quotations (Customer)
    Route::get('/quotations', [\App\Http\Controllers\CustomerQuotationController::class, 'index'])->name('quotations.index');
    Route::get('/quotations/{quotation}', [\App\Http\Controllers\CustomerQuotationController::class, 'show'])->name('quotations.show');
    Route::patch('/quotations/{quotation}/status', [\App\Http\Controllers\CustomerQuotationController::class, 'updateStatus'])->name('quotations.status');

    // Purchase Orders (Customer)
    Route::get('/purchase-orders', [\App\Http\Controllers\PurchaseOrderController::class, 'index'])->name('purchase-orders.index');
    Route::get('/purchase-orders/create', [\App\Http\Controllers\PurchaseOrderController::class, 'create'])->name('purchase-orders.create');
    Route::post('/purchase-orders', [\App\Http\Controllers\PurchaseOrderController::class, 'store'])->name('purchase-orders.store');

    // Division Routes
    Route::prefix('division')->name('division.')->group(function () {
        Route::get('/job-sheets', [\App\Http\Controllers\DivisionJobSheetController::class, 'index'])->name('job-sheets.index');
        Route::patch('/job-sheets/{job_sheet}/status', [\App\Http\Controllers\DivisionJobSheetController::class, 'updateStatus'])->name('job-sheets.status');
    });

    // Purchaser Routes
    Route::prefix('purchaser')->name('purchaser.')->group(function () {
        Route::get('/outbound-pos', [\App\Http\Controllers\PurchaserOutboundPoController::class, 'index'])->name('outbound-pos.index');
        Route::get('/outbound-pos/{job_sheet}/create', [\App\Http\Controllers\PurchaserOutboundPoController::class, 'create'])->name('outbound-pos.create');
        Route::post('/outbound-pos/{job_sheet}', [\App\Http\Controllers\PurchaserOutboundPoController::class, 'store'])->name('outbound-pos.store');
        Route::patch('/outbound-pos/{outbound_po}/status', [\App\Http\Controllers\PurchaserOutboundPoController::class, 'updateStatus'])->name('outbound-pos.status');
    });

    // UPM Routes
    Route::prefix('upm')->name('upm.')->group(function () {
        // Inquiries
        Route::get('/inquiries', [\App\Http\Controllers\UpmInquiryController::class, 'index'])->name('inquiries.index');
        Route::get('/inquiries/{inquiry}', [\App\Http\Controllers\UpmInquiryController::class, 'show'])->name('inquiries.show');
        Route::patch('/inquiries/{inquiry}/feasibility', [\App\Http\Controllers\UpmInquiryController::class, 'updateFeasibility'])->name('inquiries.feasibility');
        
        // Quotations
        Route::get('/quotations', [\App\Http\Controllers\UpmQuotationController::class, 'index'])->name('quotations.index');
        Route::get('/quotations/{inquiry}/create', [\App\Http\Controllers\UpmQuotationController::class, 'create'])->name('quotations.create');
        Route::post('/quotations/{inquiry}', [\App\Http\Controllers\UpmQuotationController::class, 'store'])->name('quotations.store');
        // Job Sheets
        Route::get('/job-sheets', [\App\Http\Controllers\UpmJobSheetController::class, 'index'])->name('job-sheets.index');
        Route::get('/job-sheets/{purchase_order}/create', [\App\Http\Controllers\UpmJobSheetController::class, 'create'])->name('job-sheets.create');
        Route::post('/job-sheets/{purchase_order}', [\App\Http\Controllers\UpmJobSheetController::class, 'store'])->name('job-sheets.store');
    });
});

require __DIR__.'/auth.php';
