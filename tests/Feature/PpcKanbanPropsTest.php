<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\E2EBaselineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PpcKanbanPropsTest extends TestCase
{
    use RefreshDatabase;

    public function test_kanban_job_sheets_expose_snake_case_relations_used_by_the_cards(): void
    {
        $this->seed(E2EBaselineSeeder::class);

        $this->actingAs(User::where('email', 'staff.ppc@polman.com')->firstOrFail())
            ->get(route('ppc.job-sheets.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->component('PPC/JobSheets/Index')
                ->where('jobSheets.0.purchase_order.quotation.inquiry.customer.name', fn ($name) => filled($name))
                ->where('jobSheets.0.purchase_order.quotation.inquiry.request_type', fn ($type) => filled($type))
                ->etc());
    }
}
