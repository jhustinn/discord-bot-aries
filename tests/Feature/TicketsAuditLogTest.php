<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\GlobalDepartemen;
use App\Models\GlobalDepartemenSubscription;
use App\Models\GlobalSubscriptionPlan;
use App\Models\User;
use App\Models\VerificationTicket;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class TicketsAuditLogTest extends TestCase
{
    use RefreshDatabase;

    private function createSuperAdmin(GlobalDepartemen $dep): User
    {
        return User::create([
            'global_departemen_id' => $dep->global_departemen_id,
            'role' => User::ROLE_SUPERADMIN,
            'name' => 'Audit Super Admin',
            'email' => 'audit-super@aries.test',
            'password' => Hash::make('secret123'),
            'is_active' => true,
        ]);
    }

    private function createDeptAdmin(GlobalDepartemen $dep): User
    {
        $plan = GlobalSubscriptionPlan::where('code', 'enterprise')->first()
            ?? GlobalSubscriptionPlan::orderByDesc('sort_order')->first();

        if ($plan && !GlobalDepartemenSubscription::where('global_departemen_id', $dep->global_departemen_id)->exists()) {
            GlobalDepartemenSubscription::create([
                'global_departemen_id' => $dep->global_departemen_id,
                'global_subscription_plans_id' => $plan->global_subscription_plans_id,
                'status' => GlobalDepartemenSubscription::STATUS_ACTIVE,
                'billing_cycle' => 'lifetime',
                'starts_at' => now(),
            ]);
        }

        return User::create([
            'global_departemen_id' => $dep->global_departemen_id,
            'role' => User::ROLE_ADMIN,
            'name' => 'Audit Dept Admin',
            'email' => 'audit-admin@aries.test',
            'password' => Hash::make('secret123'),
            'is_active' => true,
            'allowed_menus' => User::DEPARTEMEN_MENUS,
        ]);
    }

    public function test_tickets_page_renders_with_audit_logs_and_stats_props(): void
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
        $super = $this->createSuperAdmin($dep);

        $res = $this->actingAs($super)->get('/tickets?tab=logs');
        $res->assertOk();
        $res->assertSee('auditLogs', false);
        $res->assertSee('hookLogs', false);
        $res->assertSee('logStats', false);
        $res->assertSee('canManageLogs', false);
    }

    public function test_ticket_approval_and_deletion_record_detailed_before_after_audit_logs(): void
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
        $super = $this->createSuperAdmin($dep);

        $ticket = VerificationTicket::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'discord_users_id' => '111222333444555666',
            'in_game_name' => 'AdmTest',
            'player_id' => 'MW999888',
            'player_name' => 'AdmTest',
            'player_level' => 50,
            'ticket_status' => 'PENDING',
        ]);

        // Approve with admin note
        $this->actingAs($super)
            ->patch("/tickets/{$ticket->verification_tickets_id}/status", [
                'status' => 'APPROVED',
                'note' => 'Screenshot verified by officer',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $approveLogs = AuditLog::withoutGlobalScope('departemen')
            ->where('action', 'TICKET_APPROVED')
            ->where('target_id', $ticket->verification_tickets_id)
            ->get();

        // Must NOT be duplicated by fallback middleware
        $this->assertCount(1, $approveLogs);
        $log = $approveLogs->first();
        $this->assertSame('TICKETS', $log->action_category);
        $this->assertSame('PENDING', $log->old_value);
        $this->assertSame('APPROVED', $log->new_value);
        $this->assertSame('Audit Super Admin', $log->username);
        $this->assertSame('Screenshot verified by officer', $log->details['note'] ?? null);
        $this->assertSame('web_panel', $log->details['source'] ?? null);
        $this->assertNotEmpty($log->details['ip_address'] ?? null);

        // Delete ticket -> must capture JSON snapshot in old_value
        $this->actingAs($super)
            ->delete("/tickets/{$ticket->verification_tickets_id}")
            ->assertRedirect()
            ->assertSessionHas('success');

        $delLog = AuditLog::withoutGlobalScope('departemen')
            ->where('action', 'TICKET_DELETED')
            ->where('target_id', $ticket->verification_tickets_id)
            ->firstOrFail();

        $this->assertSame('warning', $delLog->status);
        $this->assertStringContainsString('MW999888', (string) $delLog->old_value);
        $this->assertStringContainsString('APPROVED', (string) $delLog->old_value);
    }

    public function test_fallback_middleware_logs_other_mutations_and_redacts_secrets(): void
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
        $super = $this->createSuperAdmin($dep);

        $this->actingAs($super)
            ->post('/ships', [
                'name' => 'USS Zumwalt Test',
                'ship_class' => 'Destroyer',
                'tier' => 3,
                'discord_token' => 'SHOULD_NOT_APPEAR_IN_LOGS',
                'password' => 'SUPER_SECRET_PASSWORD',
            ])
            ->assertRedirect();

        $shipLog = AuditLog::withoutGlobalScope('departemen')
            ->where('action_category', 'CLAN')
            ->where('target_type', 'ship')
            ->latest('created_at')
            ->firstOrFail();

        $this->assertSame('USS Zumwalt Test', $shipLog->target_name);
        $serialized = json_encode($shipLog->details);
        $this->assertStringNotContainsString('SHOULD_NOT_APPEAR_IN_LOGS', $serialized);
        $this->assertStringNotContainsString('SUPER_SECRET_PASSWORD', $serialized);
        $this->assertStringContainsString('***REDACTED***', $serialized);
    }

    public function test_auth_login_and_failed_login_are_audited_without_passwords(): void
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
        $super = $this->createSuperAdmin($dep);

        // Failed login
        $this->post('/signin', [
            'email' => $super->email,
            'password' => 'wrong-pass-xyz',
        ])->assertRedirect();

        $failLog = AuditLog::withoutGlobalScope('departemen')
            ->where('action', 'AUTH_LOGIN_FAILED')
            ->latest('created_at')
            ->firstOrFail();

        $this->assertSame('failed', $failLog->status);
        $this->assertStringNotContainsString('wrong-pass-xyz', json_encode($failLog->details));

        // Successful login
        $this->post('/signin', [
            'email' => $super->email,
            'password' => 'secret123',
        ])->assertRedirect('/');

        $okLog = AuditLog::withoutGlobalScope('departemen')
            ->where('action', 'AUTH_LOGIN')
            ->where('user_id', (string) $super->auth_users_id)
            ->firstOrFail();

        $this->assertSame('success', $okLog->status);
        $this->assertSame('AUTH', $okLog->action_category);
    }

    public function test_only_superadmin_can_delete_or_clear_audit_logs(): void
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();
        $super = $this->createSuperAdmin($dep);
        $admin = $this->createDeptAdmin($dep);

        $entry = AuditLog::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'action' => 'SAMPLE_TEST_ACTION',
            'action_category' => 'TICKETS',
            'user_id' => 'system',
            'username' => 'System',
            'status' => 'success',
        ]);

        // Dept admin forbidden
        $this->actingAs($admin)->delete("/tickets/logs/{$entry->system_audit_logs_id}")->assertForbidden();
        $this->actingAs($admin)->delete('/tickets/logs/clear')->assertForbidden();

        // Super admin allowed
        $this->actingAs($super)->delete("/tickets/logs/{$entry->system_audit_logs_id}")->assertRedirect();
        $this->assertDatabaseMissing('system.system_audit_logs', [
            'system_audit_logs_id' => $entry->system_audit_logs_id,
        ]);

        AuditLog::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'action' => 'TO_CLEAR_1',
            'action_category' => 'TICKETS',
            'user_id' => 'system',
            'username' => 'System',
            'status' => 'success',
        ]);

        $this->actingAs($super)
            ->delete('/tickets/logs/clear', ['category' => 'TICKETS'])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertSame(0, AuditLog::withoutGlobalScope('departemen')->where('action', 'TO_CLEAR_1')->count());
        $this->assertDatabaseHas('system.system_audit_logs', ['action' => 'AUDIT_LOGS_CLEARED']);
    }
}
