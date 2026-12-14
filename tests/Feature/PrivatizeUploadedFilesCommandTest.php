<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\Invoice;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Phase 11 (B-1): pms:files:privatize — dry run, copy with checksum, rollback, purge, and its refusals. */
class PrivatizeUploadedFilesCommandTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(E2EBaselineSeeder::class);
        foreach (['public', 'secure', 'local'] as $disk) {
            Storage::fake($disk);
        }
        DB::table('inquiries')->update(['attachment_path' => null]);
        DB::table('purchase_orders')->update(['document_path' => null]);
        DB::table('invoices')->update(['dp_proof_path' => null, 'payment_proof_path' => null]);

        [$a, $b, $c] = Inquiry::orderBy('id')->take(3)->get()->all();
        $a->forceFill(['attachment_path' => 'inquiries/lama-a.pdf'])->save();          // to copy
        $b->forceFill(['attachment_path' => 'inquiries/hilang.pdf'])->save();          // missing
        $c->forceFill(['attachment_path' => 'inquiries/lama-a.pdf'])->save();          // duplicate reference
        $invoice = Invoice::orderBy('id')->first();
        $invoice->forceFill(['dp_proof_path' => 'payment_proofs/dp.png', 'payment_proof_path' => '../.env'])->save(); // to copy, invalid
        Storage::disk('public')->put('inquiries/lama-a.pdf', '%PDF lama a');
        Storage::disk('public')->put('payment_proofs/dp.png', 'PNG dp');
        Storage::disk('public')->put('inquiries/yatim.pdf', 'orphan');
    }

    private function latestManifest(string $mode): string
    {
        return collect(Storage::disk('local')->files('file-migrations'))->filter(fn ($f) => str_ends_with($f, "-{$mode}.json"))->sort()->last();
    }

    public function test_dry_run_reports_every_category_and_writes_nothing(): void
    {
        $this->artisan('pms:files:privatize')
            ->expectsOutputToContain('to_copy: 2')
            ->expectsOutputToContain('missing: 1')
            ->expectsOutputToContain('invalid: 1')
            ->expectsOutputToContain('duplicate_references: 1')
            ->expectsOutputToContain('unreferenced_public_files: 1')
            ->assertSuccessful();

        $this->assertSame([], Storage::disk('secure')->allFiles());
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertCount(3, Storage::disk('public')->allFiles());
    }

    public function test_execute_copies_with_verified_checksums_keeps_public_and_db_unchanged(): void
    {
        $before = DB::table('inquiries')->orderBy('id')->pluck('attachment_path')->all();
        $this->artisan('pms:files:privatize --execute')->assertSuccessful();

        Storage::disk('secure')->assertExists(['inquiries/lama-a.pdf', 'payment_proofs/dp.png']);
        Storage::disk('public')->assertExists(['inquiries/lama-a.pdf', 'payment_proofs/dp.png', 'inquiries/yatim.pdf']);
        Storage::disk('secure')->assertMissing('inquiries/yatim.pdf');
        $this->assertSame('%PDF lama a', Storage::disk('secure')->get('inquiries/lama-a.pdf'));
        $this->assertSame($before, DB::table('inquiries')->orderBy('id')->pluck('attachment_path')->all());

        $manifest = json_decode(Storage::disk('local')->get($this->latestManifest('execute')), true);
        $this->assertSame(hash('sha256', '%PDF lama a'), $manifest['copied']['inquiries/lama-a.pdf']);

        // Second run: nothing left to copy, the private copy is never overwritten.
        $this->artisan('pms:files:privatize')->expectsOutputToContain('both_identical: 2')->assertSuccessful();
    }

    public function test_conflicting_private_copy_is_reported_not_overwritten(): void
    {
        Storage::disk('secure')->put('inquiries/lama-a.pdf', 'different');
        $this->artisan('pms:files:privatize --execute')->expectsOutputToContain('conflict: 1')->assertSuccessful();
        $this->assertSame('different', Storage::disk('secure')->get('inquiries/lama-a.pdf'));
    }

    public function test_rollback_removes_only_the_copies_of_that_manifest(): void
    {
        Storage::disk('secure')->put('inquiries/baru.pdf', 'uploaded after cutover');
        $this->artisan('pms:files:privatize --execute')->assertSuccessful();
        $this->artisan('pms:files:privatize --rollback='.$this->latestManifest('execute'))->assertSuccessful();

        Storage::disk('secure')->assertMissing(['inquiries/lama-a.pdf', 'payment_proofs/dp.png']);
        Storage::disk('secure')->assertExists('inquiries/baru.pdf');
        Storage::disk('public')->assertExists(['inquiries/lama-a.pdf', 'payment_proofs/dp.png']);
    }

    public function test_purge_requires_confirm_deletes_only_verified_public_copies_and_rollback_restores_them(): void
    {
        $this->artisan('pms:files:privatize --execute')->assertSuccessful();
        $execute = $this->latestManifest('execute');

        $this->artisan("pms:files:privatize --purge-public={$execute}")->assertFailed();
        Storage::disk('public')->assertExists('inquiries/lama-a.pdf');

        Storage::disk('public')->put('payment_proofs/dp.png', 'changed after copy');
        $this->artisan("pms:files:privatize --purge-public={$execute} --confirm")->assertFailed(); // one kept
        Storage::disk('public')->assertMissing('inquiries/lama-a.pdf');
        Storage::disk('public')->assertExists('payment_proofs/dp.png');
        Storage::disk('public')->assertExists('inquiries/yatim.pdf');

        // Rollback after purge: the purged public copy is restored from the verified private copy first.
        $this->artisan("pms:files:privatize --rollback={$execute}")->assertSuccessful();
        $this->assertSame('%PDF lama a', Storage::disk('public')->get('inquiries/lama-a.pdf'));
        Storage::disk('secure')->assertMissing('inquiries/lama-a.pdf');
    }

    public function test_edited_manifest_cannot_reach_files_outside_the_upload_directories(): void
    {
        $this->artisan('pms:files:privatize --execute')->assertSuccessful();
        $name = $this->latestManifest('execute');
        $manifest = json_decode(Storage::disk('local')->get($name), true);
        Storage::disk('public')->put('config/keep.txt', 'same');
        Storage::disk('secure')->put('config/keep.txt', 'same');
        $manifest['copied']['config/keep.txt'] = hash('sha256', 'same');
        Storage::disk('local')->put($name, json_encode($manifest));

        $this->artisan("pms:files:privatize --purge-public={$name} --confirm")->assertFailed();
        Storage::disk('public')->assertExists('config/keep.txt');
        $this->artisan("pms:files:privatize --rollback={$name}")->assertFailed();
        Storage::disk('secure')->assertExists('config/keep.txt');
    }

    public function test_unknown_manifest_name_is_refused(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->artisan('pms:files:privatize --rollback=../../.env')->run();
    }
}
