<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\BattleRecord;
use App\Models\ClanWar;
use App\Models\DiscordUser;
use App\Models\Ship;
use App\Models\VerificationTicket;
use App\Models\VerifiedPlayer;
use App\Services\Discord\DiscordRestService;
use App\Services\MediaStorageService;
use Illuminate\Support\Carbon;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        $totalUsers = DiscordUser::count();
        $totalTickets = VerificationTicket::count();
        $pending = VerificationTicket::where('ticket_status', 'PENDING')->count();
        $approved = VerificationTicket::where('ticket_status', 'APPROVED')->count();
        $rejected = VerificationTicket::where('ticket_status', 'REJECTED')->count();
        $totalPlayers = VerifiedPlayer::count();
        $totalRecords = BattleRecord::count();
        $totalShips = Ship::count();
        $activeWars = ClanWar::whereIn('status', ['SCHEDULED', 'IN_PROGRESS'])->count();

        // Last 7 days ticket volume
        $weeklyData = [];
        for ($i = 6; $i >= 0; $i--) {
            $day = Carbon::today()->subDays($i);
            $count = VerificationTicket::whereDate('created_at', $day)->count();
            $weeklyData[] = [
                'label' => $day->format('D'),
                'date' => $day->format('Y-m-d'),
                'count' => $count,
            ];
        }

        $recentTickets = VerificationTicket::orderBy('created_at', 'desc')
            ->limit(8)
            ->get()
            ->map(fn ($t) => [
                'ticket_id' => $t->ticket_id,
                'user_id' => $t->user_id,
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
                'totalUsers' => $totalUsers,
                'totalTickets' => $totalTickets,
                'pendingTickets' => $pending,
                'approvedTickets' => $approved,
                'rejectedTickets' => $rejected,
                'totalPlayers' => $totalPlayers,
                'totalRecords' => $totalRecords,
                'totalShips' => $totalShips,
                'activeWars' => $activeWars,
            ],
            'weeklyData' => $weeklyData,
            'recentTickets' => $recentTickets,
        ]);
    }

    public function botMonitor(DiscordRestService $discord)
    {
        return Inertia::render('BotMonitor/Index', [
            'botStatus' => $discord->getBotStatus(),
        ]);
    }

    public function settings(DiscordRestService $discord)
    {
        return Inertia::render('Settings/Index', [
            'botConfig' => [
                'appUrl' => config('app.url'),
                'laravelVersion' => app()->version(),
                'phpVersion' => PHP_VERSION,
                'dbConnection' => config('database.default'),
                'dbDatabase' => config('database.connections.' . config('database.default') . '.database'),
                'guildId' => $discord->getGuildId() ?: 'Not configured',
                'welcomeChannelId' => config('services.discord.welcome_channel_id') ?: 'Not configured',
                'ticketCategoryId' => config('services.discord.ticket_category_id') ?: 'Not configured',
                'closedCategoryId' => config('services.discord.closed_category_id') ?: 'Not configured',
                'verifiedRoleId' => config('services.discord.verified_role_id') ?: 'Not configured',
                'discordConfigured' => $discord->isConfigured(),
                'ocrEngine' => config('services.ocr.gemini_api_key') ? 'Google Gemini 1.5 Flash Vision' : 'OCR.space Engine 2',
            ],
        ]);
    }
}
