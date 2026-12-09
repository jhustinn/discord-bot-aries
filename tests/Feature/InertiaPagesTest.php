<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class InertiaPagesTest extends TestCase
{
    use RefreshDatabase;
    public function test_guest_is_redirected_to_signin(): void
    {
        $response = $this->get('/');
        $response->assertRedirect('/signin');
    }

    public function test_signin_page_renders_inertia_component(): void
    {
        $response = $this->get('/signin');
        $response->assertStatus(200);
        $response->assertSee('Auth\/SignIn', false);
    }

    public function test_authenticated_admin_can_access_all_database_inertia_pages(): void
    {
        $user = User::firstOrCreate(
            ['email' => 'admin@aries.com'],
            ['name' => 'ARIES Administrator', 'password' => Hash::make('admin123')]
        );

        $pages = [
            '/' => 'Dashboard\/Index',
            '/tickets' => 'Tickets\/Index',
            '/users' => 'Users\/Index',
            '/ships' => 'Ships\/Index',
            '/records' => 'Records\/Index',
            '/players' => 'Players\/Index',
            '/teams' => 'Teams\/Index',
            '/wars' => 'Wars\/Index',
            '/seasons' => 'Seasons\/Index',
            '/settings' => 'Settings\/Index',
            '/roles' => 'Roles\/Index',
            '/members' => 'Members\/Index',
            '/channels' => 'Channels\/Index',
            '/bot-monitor' => 'BotMonitor\/Index',
        ];

        foreach ($pages as $url => $component) {
            $response = $this->actingAs($user)->get($url);
            $response->assertStatus(200, "Failed rendering Inertia page {$url}");
            $response->assertSee($component, false);
        }
    }
}
