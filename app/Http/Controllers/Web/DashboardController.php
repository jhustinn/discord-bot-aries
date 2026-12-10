<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\VerificationTicket;
use App\Services\DepartemenContext;
use App\Services\Discord\DiscordRestService;
use App\Services\MediaStorageService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        $depId = app(DepartemenContext::class)->currentId();

        // 1. Single aggregated PostgreSQL query for all 9 dashboard KPIs (replaces 9 separate COUNT queries)
        if ($depId) {
            $kpi = DB::selectOne("
                SELECT
                    (SELECT COUNT(*) FROM discord.discord_users WHERE global_departemen_id = ?) AS total_users,
                    (SELECT COUNT(*) FROM verification.verification_tickets WHERE global_departemen_id = ?) AS total_tickets,
                    (SELECT COUNT(*) FROM verification.verification_tickets WHERE global_departemen_id = ? AND ticket_status = 'PENDING') AS pending_tickets,
                    (SELECT COUNT(*) FROM verification.verification_tickets WHERE global_departemen_id = ? AND ticket_status = 'APPROVED') AS approved_tickets,
                    (SELECT COUNT(*) FROM verification.verification_tickets WHERE global_departemen_id = ? AND ticket_status = 'REJECTED') AS rejected_tickets,
                    (SELECT COUNT(*) FROM verification.verification_players WHERE global_departemen_id = ?) AS total_players,
                    (SELECT COUNT(*) FROM game.game_battle_records WHERE global_departemen_id = ?) AS total_records,
                    (SELECT COUNT(*) FROM game.game_ships WHERE global_departemen_id = ?) AS total_ships,
                    (SELECT COUNT(*) FROM clan.clan_wars WHERE global_departemen_id = ? AND status IN ('SCHEDULED', 'IN_PROGRESS')) AS active_wars
            ", array_fill(0, 9, $depId));
        } else {
            $kpi = DB::selectOne("
                SELECT
                    (SELECT COUNT(*) FROM discord.discord_users) AS total_users,
                    (SELECT COUNT(*) FROM verification.verification_tickets) AS total_tickets,
                    (SELECT COUNT(*) FROM verification.verification_tickets WHERE ticket_status = 'PENDING') AS pending_tickets,
                    (SELECT COUNT(*) FROM verification.verification_tickets WHERE ticket_status = 'APPROVED') AS approved_tickets,
                    (SELECT COUNT(*) FROM verification.verification_tickets WHERE ticket_status = 'REJECTED') AS rejected_tickets,
                    (SELECT COUNT(*) FROM verification.verification_players) AS total_players,
                    (SELECT COUNT(*) FROM game.game_battle_records) AS total_records,
                    (SELECT COUNT(*) FROM game.game_ships) AS total_ships,
                    (SELECT COUNT(*) FROM clan.clan_wars WHERE status IN ('SCHEDULED', 'IN_PROGRESS')) AS active_wars
            ");
        }

        // 2. Single GROUP BY query for last 7 days ticket volume (replaces 7 separate whereDate queries)
        $startDate = Carbon::today()->subDays(6);
        $dailyCounts = VerificationTicket::query()
            ->selectRaw('DATE(created_at) as ticket_date, COUNT(*) as total')
            ->where('created_at', '>=', $startDate)
            ->groupByRaw('DATE(created_at)')
            ->pluck('total', 'ticket_date');

        $weeklyData = [];
        for ($i = 6; $i >= 0; $i--) {
            $day = Carbon::today()->subDays($i);
            $dateStr = $day->format('Y-m-d');
            $weeklyData[] = [
                'label' => $day->format('D'),
                'date' => $dateStr,
                'count' => (int) ($dailyCounts[$dateStr] ?? 0),
            ];
        }

        // 3. Recent 8 tickets (narrow column select)
        $recentTickets = VerificationTicket::orderBy('created_at', 'desc')
            ->limit(8)
            ->get([
                'verification_tickets_id',
                'discord_users_id',
                'in_game_name',
                'player_id',
                'player_name',
                'player_level',
                'ticket_status',
                'permanent_image_url',
                'created_at',
            ])
            ->map(fn ($t) => [
                'ticket_id' => $t->verification_tickets_id,
                'user_id' => $t->discord_users_id,
                'in_game_name' => $t->in_game_name,
                'player_id' => $t->player_id,
                'player_name' => $t->player_name,
                'player_level' => $t->player_level,
                'ticket_status' => $t->ticket_status,
                'permanent_image_url' => MediaStorageService::normalizeUrl($t->permanent_image_url),
                'created_at' => $t->created_at?->toIso8601String(),
            ]);

        return Inertia::render('Dashboard/Index', [
            'stats' => [
                'totalUsers' => (int) ($kpi->total_users ?? 0),
                'totalTickets' => (int) ($kpi->total_tickets ?? 0),
                'pendingTickets' => (int) ($kpi->pending_tickets ?? 0),
                'approvedTickets' => (int) ($kpi->approved_tickets ?? 0),
                'rejectedTickets' => (int) ($kpi->rejected_tickets ?? 0),
                'totalPlayers' => (int) ($kpi->total_players ?? 0),
                'totalRecords' => (int) ($kpi->total_records ?? 0),
                'totalShips' => (int) ($kpi->total_ships ?? 0),
                'activeWars' => (int) ($kpi->active_wars ?? 0),
            ],
            'weeklyData' => $weeklyData,
            'recentTickets' => $recentTickets,
        ]);
    }

    public function settings(
        \Illuminate\Http\Request $request,
        DiscordRestService $discord,
        \App\Services\Discord\BotConfigService $botConfig,
        \App\Services\DepartemenContext $context,
        \App\Services\Subscription\SubscriptionGateService $gate
    ) {
        $user = $request->user();
        $dep = $context->current();
        $depId = $dep?->global_departemen_id;

        return Inertia::render('Settings/Index', [
            'botConfig' => [
                'appUrl' => config('app.url'),
                'laravelVersion' => app()->version(),
                'phpVersion' => PHP_VERSION,
                'dbConnection' => config('database.default'),
                'dbDatabase' => config('database.connections.' . config('database.default') . '.database'),
                'guildId' => $discord->getGuildId() ?: 'Not configured',
                'welcomeChannelId' => $botConfig->get('welcome_channel_id') ?: 'Not configured',
                'ticketCategoryId' => $botConfig->get('ticket_category_id') ?: 'Not configured',
                'closedCategoryId' => $botConfig->get('closed_category_id') ?: 'Not configured',
                'verifiedRoleId' => $botConfig->get('verified_role_id') ?: 'Not configured',
                'discordConfigured' => $discord->isConfigured(),
                'ocrEngine' => $botConfig->get('gemini_api_key') ? 'Google Gemini 1.5 Flash Vision' : 'OCR.space Engine 2',
            ],
            'clientSetup' => $dep ? [
                'global_departemen_id' => $dep->global_departemen_id,
                'code' => $dep->code,
                'name' => $dep->name,
                'brand_name' => $dep->brand_name ?: $dep->displayBrandName(),
                'clan_tag' => $dep->clan_tag ?? '',
                'logo_url' => MediaStorageService::normalizeUrl($dep->logo_url),
                'favicon_url' => MediaStorageService::normalizeUrl($dep->favicon_url),
                'primary_color' => $dep->effectivePrimaryColor(),
                'timezone' => $dep->settings['timezone'] ?? 'Asia/Jakarta',
                'default_locale' => $dep->settings['default_locale'] ?? 'id',
                'support_contact' => $dep->settings['support_contact'] ?? '',
                'footer_text' => $dep->settings['footer_text'] ?? '',
                'can_customize_branding' => $gate->hasFeature('custom_branding', $depId, $user),
                'can_customize_theme' => $gate->hasFeature('custom_theme_color', $depId, $user),
            ] : null,
            'subscriptionSummary' => $depId ? $gate->summary($depId, true) : null,
        ]);
    }
}
