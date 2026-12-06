<?php

namespace Tests\Feature;

use App\Models\Inquiry;
use App\Models\Invoice;
use App\Models\Quotation;
use App\Models\User;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\RouteAccessMatrix;
use Tests\TestCase;

class RoleAccessMatrixTest extends TestCase
{
    use RefreshDatabase;

    private const FINGERPRINT_TABLES = [
        'users', 'inquiries', 'quotations', 'purchase_orders', 'job_sheets', 'outbound_pos',
        'delivery_orders', 'invoices', 'receipts', 'vendors', 'vendor_quotations',
    ];

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(E2EBaselineSeeder::class);
    }

    public static function roles(): array
    {
        return array_combine(RouteAccessMatrix::ROLES, array_map(fn ($role) => [$role], RouteAccessMatrix::ROLES));
    }

    public function test_matrix_covers_every_application_route(): void
    {
        $registered = [];

        foreach (Route::getRoutes() as $route) {
            if (in_array($route->uri(), RouteAccessMatrix::VENDOR_URIS, true)) {
                continue;
            }

            $method = collect($route->methods())->reject(fn ($m) => $m === 'HEAD')->first();
            $registered[$route->getName() ?? "{$method} {$route->uri()}"] = $method;
        }

        $matrix = array_map(fn ($entry) => $entry['method'], RouteAccessMatrix::routes());

        ksort($registered);
        ksort($matrix);

        $this->assertSame($registered, $matrix, 'Route baru/berubah: perbarui tests/Support/RouteAccessMatrix.php beserta dokumentasi matriks akses.');
    }

    public function test_guest_access_follows_matrix(): void
    {
        foreach (RouteAccessMatrix::routes() as $key => $entry) {
            $isWrite = $entry['method'] !== 'GET';

            if (in_array($entry['allow'], ['public', 'guest'], true)) {
                if (! $isWrite && is_string($entry['expect']) && $entry['expect'] !== 'redirect') {
                    $this->assertComponent($this->hit($key, $entry), $entry['expect'], "guest → {$key}");
                }

                continue;
            }

            $this->hit($key, $entry)->assertRedirect(route('login'));
        }
    }

    #[DataProvider('roles')]
    public function test_role_access_follows_matrix(string $role): void
    {
        $this->actingAs($this->userFor($role));
        $before = $this->fingerprint();

        foreach (RouteAccessMatrix::routes() as $key => $entry) {
            $isWrite = $entry['method'] !== 'GET';
            $label = "{$role} → {$entry['method']} {$key}";

            if ($entry['allow'] === 'guest') {
                $this->assertTrue($this->hit($key, $entry)->isRedirect(), "{$label} seharusnya redirect (khusus tamu).");

                continue;
            }

            if (! RouteAccessMatrix::allows($entry, $role)) {
                $this->assertSame(403, $this->hit($key, $entry)->getStatusCode(), "{$label} seharusnya 403.");

                continue;
            }

            if ($isWrite || $entry['expect'] === null) {
                continue;
            }

            $response = $this->hit($key, $entry);

            if ($entry['expect'] === 'redirect') {
                $this->assertTrue($response->isRedirect(), "{$label} seharusnya redirect.");
            } else {
                $this->assertComponent($response, $entry['expect'], $label);
            }
        }

        $this->assertSame($before, $this->fingerprint(), "Request yang ditolak untuk role {$role} tidak boleh mengubah data.");
    }

    public function test_customer_cannot_reach_documents_of_another_customer(): void
    {
        $owner = User::where('email', E2EBaselineSeeder::SECOND_CUSTOMER_EMAIL)->firstOrFail();
        $foreignQuotation = Quotation::where('quotation_number', 'Q26.0004')->firstOrFail();
        $foreignInquiry = Inquiry::where('document_number', 'RFQ26.0017')->firstOrFail();
        $foreignInvoice = Invoice::where('invoice_number', 'Inv-26.11.0004')->firstOrFail();
        $foreignDo = $foreignInvoice->jobSheet->deliveryOrder;
        $foreignReceipt = $foreignInvoice->receipt;

        $this->assertSame($owner->id, $foreignInquiry->customer_id);

        $this->actingAs($this->userFor('customer'));
        $before = $this->fingerprint();

        $this->get(route('quotations.show', $foreignQuotation))->assertForbidden();
        $this->get(route('quotations.print', $foreignQuotation))->assertForbidden();
        $this->post(route('quotations.status', $foreignQuotation), ['status' => 'rejected', 'rejection_reason' => 'x'])->assertForbidden();
        $this->get(route('inquiries.edit', $foreignInquiry))->assertForbidden();
        $this->patch(route('inquiries.update', $foreignInquiry), ['request_type' => 'Konsultasi'])->assertForbidden();
        $this->get(route('invoices.print', $foreignInvoice))->assertForbidden();
        $this->get(route('receipts.print', $foreignReceipt))->assertForbidden();
        $this->get(route('delivery-orders.print', $foreignDo))->assertForbidden();
        $this->post(route('customer.invoices.pay', $foreignInvoice), ['payment_method_preference' => 'COD'])->assertForbidden();

        $this->assertSame($before, $this->fingerprint());

        $this->get(route('quotations.index'))->assertInertia(fn (Assert $page) => $page
            ->component('Quotations/Index')
            ->where('quotations', fn ($items) => collect($items)->pluck('quotation_number')->doesntContain('Q26.0004')));
        $this->get(route('inquiries.index'))->assertInertia(fn (Assert $page) => $page
            ->where('inquiries', fn ($items) => collect($items)->pluck('document_number')->doesntContain('RFQ26.0017')));
        $this->get(route('customer.invoices.index'))->assertInertia(fn (Assert $page) => $page
            ->where('invoices', fn ($items) => collect($items)->pluck('invoice_number')->doesntContain('Inv-26.11.0004')));
    }

    public function test_customer_can_print_own_documents(): void
    {
        $invoice = Invoice::where('invoice_number', 'Inv-26.11.0004')->firstOrFail();

        $this->actingAs(User::where('email', E2EBaselineSeeder::SECOND_CUSTOMER_EMAIL)->firstOrFail());

        $this->assertComponent($this->get(route('invoices.print', $invoice)), 'Finance/Invoices/Print', 'owner → invoices.print');
        $this->assertComponent($this->get(route('receipts.print', $invoice->receipt)), 'Finance/Receipts/Print', 'owner → receipts.print');
        $this->assertComponent($this->get(route('delivery-orders.print', $invoice->jobSheet->deliveryOrder)), 'Logistik/DeliveryOrders/Print', 'owner → delivery-orders.print');
    }

    private function userFor(string $role): User
    {
        $email = $role === 'customer' ? 'customer@polman.com' : str_replace('_', '.', $role).'@polman.com';

        return User::where('email', $email)->firstOrFail();
    }

    private function hit(string $key, array $entry): TestResponse
    {
        $params = isset($entry['params']) ? $entry['params']() : [];
        $url = isset($entry['uri']) ? url($entry['uri']) : route($key, $params);

        return $this->call($entry['method'], $url, $entry['payload'] ?? []);
    }

    private function assertComponent(TestResponse $response, string $component, string $label): void
    {
        $this->assertSame(200, $response->getStatusCode(), "{$label} seharusnya 200.");
        $response->assertInertia(fn (Assert $page) => $page->component($component));
    }

    private function fingerprint(): string
    {
        return md5(json_encode(array_map(
            fn ($table) => DB::table($table)->orderBy('id')->get(),
            self::FINGERPRINT_TABLES,
        )));
    }
}
