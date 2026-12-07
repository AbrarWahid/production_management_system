<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Locks the dashboard props contract the redesigned Dashboard.jsx relies on (Fase 5: no backend change). */
class DashboardPropsTest extends TestCase
{
    use RefreshDatabase;

    public static function roles(): array
    {
        $dpb = ['total_inquiries', 'active_quotations', 'pending_pos', 'active_job_sheets'];
        $ppc = ['ppc_pending', 'ppc_in_progress', 'ppc_completed'];
        $log = ['logistik_pending_vendor_pos', 'logistik_active_vendor_pos', 'logistik_ready_for_do', 'logistik_completed_dos'];
        $fin = ['finance_pending_invoices', 'finance_pending_verification', 'finance_unpaid_invoices', 'finance_unpaid_vendors'];

        return [
            'customer' => ['customer', null],
            'staff_dpb' => ['staff_dpb', $dpb], 'ketua_dpb' => ['ketua_dpb', $dpb],
            'staff_ppc' => ['staff_ppc', $ppc], 'ketua_ppc' => ['ketua_ppc', $ppc],
            'staff_logistik' => ['staff_logistik', $log], 'ketua_logistik' => ['ketua_logistik', $log],
            'staff_finance' => ['staff_finance', $fin], 'ketua_finance' => ['ketua_finance', $fin],
        ];
    }

    #[DataProvider('roles')]
    public function test_dashboard_props_per_role(string $role, ?array $keys): void
    {
        $user = User::factory()->create(['role' => $role]);

        $this->actingAs($user)->get(route('dashboard'))->assertOk()->assertInertia(function (Assert $page) use ($keys) {
            $page->component('Dashboard');
            if ($keys === null) {
                $page->where('stats', null);
            } else {
                $page->has('stats', count($keys));
                foreach ($keys as $key) {
                    $page->where("stats.$key", fn ($value) => is_int($value));
                }
            }
        });
    }
}
