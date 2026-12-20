<?php

use App\Http\Controllers\Web\AuthController;
use App\Http\Controllers\Web\BillingController;
use App\Http\Controllers\Web\BotMonitorController;
use App\Http\Controllers\Web\ClanController;
use App\Http\Controllers\Web\DashboardController;
use App\Http\Controllers\Web\DepartemenController;
use App\Http\Controllers\Web\DiscordActivityController;
use App\Http\Controllers\Web\DiscordHookController;
use App\Http\Controllers\Web\DiscordManagementController;
use App\Http\Controllers\Web\LocaleController;
use App\Http\Controllers\Web\RoleController;
use App\Http\Controllers\Web\SubscriptionPlanController;
use App\Http\Controllers\Web\TicketController;
use App\Http\Controllers\Web\UserController;
use App\Http\Controllers\Webhook\CustomEventWebhookController;
use App\Http\Controllers\Webhook\PaymentWebhookController;
use App\Services\MediaStorageService;
use Illuminate\Support\Facades\Route;

// ─── Public Media Uploads & Legacy Storage Serving ──────────────────────────
Route::get('/uploads/{path}', function (string $path) {
    $fullPath = MediaStorageService::resolveExistingFile($path);
    if ($fullPath) {
        return response()->file($fullPath);
    }
    abort(404);
})->where('path', '.*');

Route::get('/storage/v1/object/public/{path}', function (string $path) {
    $base = MediaStorageService::baseUploadsDir();
    $realBase = realpath($base);
    $candidates = [
        $base . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $path),
        $base . DIRECTORY_SEPARATOR . 'verification-attachments' . DIRECTORY_SEPARATOR . basename($path),
        $base . DIRECTORY_SEPARATOR . 'kqpipzaqpcktuwuxfgno' . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $path),
    ];

    foreach ($candidates as $candidate) {
        $resolved = realpath($candidate);
        if ($resolved && $realBase && str_starts_with($resolved, $realBase) && is_file($resolved)) {
            return response()->file($resolved);
        }
    }
    abort(404);
})->where('path', '.*');

// ─── Language Switcher (Public & Authenticated) ─────────────────────────────
Route::post('/locale', [LocaleController::class, 'update'])->name('locale.update');

// ─── Payment Gateway Webhooks (CSRF-Exempt, Signature-Verified) ──────────────
Route::post('/webhooks/payment/lemonsqueezy', [PaymentWebhookController::class, 'lemonSqueezy'])
    ->name('webhooks.payment.lemonsqueezy');
Route::post('/webhooks/payment/midtrans', [PaymentWebhookController::class, 'midtrans'])
    ->name('webhooks.payment.midtrans');

// ─── Custom Event Incoming Webhook Trigger (CSRF-Exempt, Token-Authenticated) ─
Route::post('/webhooks/events/{token}', [CustomEventWebhookController::class, 'trigger'])
    ->name('webhooks.events.trigger');

// ─── Public Routes (Auth & Ticket Transcript) ───────────────────────────────
Route::middleware('guest')->group(function () {
    Route::get('/signin', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/signin', [AuthController::class, 'login']);
});

Route::get('/transcript/{ticketId}', [TicketController::class, 'showTranscript'])->name('transcript.show');
Route::get('/transcript/{ticketId}/raw', [TicketController::class, 'downloadTranscriptRaw'])->name('transcript.raw');

// ─── Authenticated Inertia Admin Panel Routes ───────────────────────────────
Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    // ─── SUPER ADMIN ONLY (Global Multi-Client & Subscription Plans) ────────
    Route::middleware('rbac:superadmin')->group(function () {
        Route::get('/departemen', [DepartemenController::class, 'index'])->name('departemen.index');
        Route::post('/departemen', [DepartemenController::class, 'store'])->name('departemen.store');
        Route::post('/departemen/switch', [DepartemenController::class, 'switch'])->name('departemen.switch');
        Route::post('/departemen/{id}', [DepartemenController::class, 'update'])->name('departemen.update.post');
        Route::put('/departemen/{id}', [DepartemenController::class, 'update'])->name('departemen.update');
        Route::post('/departemen/{id}/subscription', [DepartemenController::class, 'updateSubscription'])->name('departemen.subscription');
        Route::delete('/departemen/{id}', [DepartemenController::class, 'destroy'])->name('departemen.destroy');

        Route::get('/subscriptions', [SubscriptionPlanController::class, 'index'])->name('subscriptions.index');
        Route::post('/subscriptions/plans', [SubscriptionPlanController::class, 'store'])->name('subscriptions.plans.store');
        Route::put('/subscriptions/plans/{id}', [SubscriptionPlanController::class, 'update'])->name('subscriptions.plans.update');
        Route::delete('/subscriptions/plans/{id}', [SubscriptionPlanController::class, 'destroy'])->name('subscriptions.plans.destroy');
        Route::post('/subscriptions/payment-settings', [SubscriptionPlanController::class, 'savePaymentSettings'])->name('subscriptions.payment-settings');
        Route::post('/subscriptions/invoices/{invoiceId}/approve', [SubscriptionPlanController::class, 'approveInvoice'])->name('subscriptions.invoices.approve');
        Route::post('/subscriptions/invoices/{invoiceId}/cancel', [SubscriptionPlanController::class, 'cancelInvoice'])->name('subscriptions.invoices.cancel');
    });

    // ─── BILLING & SUBSCRIPTION (Always Accessible for Renewals) ────────────
    Route::middleware('rbac:menu,billing')->group(function () {
        Route::get('/billing', [BillingController::class, 'index'])->name('billing.index');
        Route::post('/billing/checkout', [BillingController::class, 'checkout'])->name('billing.checkout');
        Route::get('/billing/sandbox/{invoiceId}', [BillingController::class, 'sandboxPage'])->name('billing.sandbox');
        Route::post('/billing/sandbox/{invoiceId}/complete', [BillingController::class, 'sandboxComplete'])->name('billing.sandbox.complete');
    });

    // Legacy redirects
    Route::redirect('/admin-users', '/users');
    Route::redirect('/discord-users', '/discord/members');
    Route::redirect('/players', '/members');

    // ─── DASHBOARD ──────────────────────────────────────────────────────────
    Route::get('/', [DashboardController::class, 'index'])
        ->middleware('rbac:menu,dashboard')
        ->name('dashboard');

    Route::middleware('rbac:menu,users')->group(function () {
        Route::get('/users', [UserController::class, 'index'])->name('users.index');
        Route::post('/users', [UserController::class, 'store'])->name('users.store');
        Route::put('/users/{id}', [UserController::class, 'update'])->name('users.update');
        Route::delete('/users/{id}', [UserController::class, 'destroy'])->name('users.destroy');
    });

    Route::middleware('rbac:menu,roles')->group(function () {
        Route::get('/roles', [RoleController::class, 'index'])->name('roles.index');
        Route::post('/roles/sync-discord', [RoleController::class, 'syncDiscord'])->name('roles.sync-discord');
        Route::post('/roles', [RoleController::class, 'store'])->name('roles.store');
        Route::put('/roles/{id}', [RoleController::class, 'update'])->name('roles.update');
        Route::delete('/roles/{id}', [RoleController::class, 'destroy'])->name('roles.destroy');
        Route::post('/roles/{id}/permissions', [RoleController::class, 'syncPermissions'])->name('roles.permissions');
        Route::post('/roles/user-assignments', [RoleController::class, 'assignUserRoles'])->name('roles.assign');
        Route::delete('/roles/user-assignments/{id}', [RoleController::class, 'revokeUserRole'])->name('roles.revoke');
    });

    Route::middleware('rbac:menu,tickets')->group(function () {
        Route::get('/tickets', [TicketController::class, 'index'])->name('tickets.index');
        Route::post('/tickets/logs/sync-discord', [TicketController::class, 'syncDiscordLogs'])->name('tickets.logs.sync-discord');
        Route::delete('/tickets/logs/clear', [TicketController::class, 'clearLogs'])->name('tickets.logs.clear');
        Route::delete('/tickets/logs/{logId}', [TicketController::class, 'destroyLog'])->name('tickets.logs.destroy');
        Route::patch('/tickets/{ticketId}/status', [TicketController::class, 'updateStatus'])->name('tickets.status');
        Route::post('/tickets/{ticketId}/archive', [TicketController::class, 'archive'])->name('tickets.archive');
        Route::delete('/tickets/{ticketId}', [TicketController::class, 'destroy'])->name('tickets.destroy');
    });

    // ─── DISCORD (Bot Monitor, Members & Moderation, Channels & Chat) ───────
    Route::middleware('rbac:menu,bot-monitor')->group(function () {
        Route::get('/bot-monitor', [BotMonitorController::class, 'index'])->name('bot-monitor');
        Route::post('/bot-monitor/connect', [BotMonitorController::class, 'connect'])->name('bot-monitor.connect');
        Route::post('/bot-monitor/disconnect', [BotMonitorController::class, 'disconnect'])->name('bot-monitor.disconnect');
        Route::post('/bot-monitor/restart', [BotMonitorController::class, 'restart'])->name('bot-monitor.restart');
        Route::post('/bot-monitor/test', [BotMonitorController::class, 'test'])->name('bot-monitor.test');
        Route::post('/bot-monitor/sync-commands', [BotMonitorController::class, 'syncCommands'])->name('bot-monitor.sync-commands');
        Route::post('/bot-monitor/config', [BotMonitorController::class, 'saveConfig'])->name('bot-monitor.config');
        Route::post('/bot-monitor/profile', [BotMonitorController::class, 'updateProfile'])->name('bot-monitor.profile');
        // Multi-Bot management (Departemen -> Many Bots)
        Route::post('/bot-monitor/bots', [BotMonitorController::class, 'storeBot'])->name('bot-monitor.bots.store');
        Route::post('/bot-monitor/bots/inspect', [BotMonitorController::class, 'inspectToken'])->name('bot-monitor.bots.inspect');
        Route::post('/bot-monitor/bots/{id}/select', [BotMonitorController::class, 'selectBot'])->name('bot-monitor.bots.select');
        Route::delete('/bot-monitor/bots/{id}', [BotMonitorController::class, 'destroyBot'])->name('bot-monitor.bots.destroy');
        // Multi-Server Assignment (Bot -> Many Discord Servers) + OAuth2 Auto-Assign Callback
        Route::get('/bot-monitor/oauth-invite', [BotMonitorController::class, 'oauthInvite'])->name('bot-monitor.oauth-invite');
        Route::get('/bot-monitor/oauth-callback', [BotMonitorController::class, 'oauthCallback'])->name('bot-monitor.oauth-callback');
        Route::post('/bot-monitor/servers/discover', [BotMonitorController::class, 'discoverServers'])->name('bot-monitor.servers.discover');
        Route::post('/bot-monitor/servers/assign', [BotMonitorController::class, 'assignServer'])->name('bot-monitor.servers.assign');
        Route::put('/bot-monitor/servers/{id}', [BotMonitorController::class, 'updateServerAssignment'])->name('bot-monitor.servers.update');
        Route::post('/bot-monitor/servers/{id}/select', [BotMonitorController::class, 'selectServer'])->name('bot-monitor.servers.select');
        Route::delete('/bot-monitor/servers/{id}', [BotMonitorController::class, 'unassignServer'])->name('bot-monitor.servers.destroy');
        // Slash commands
        Route::post('/bot-monitor/commands', [BotMonitorController::class, 'storeCommand'])->name('bot-monitor.commands.store');
        Route::put('/bot-monitor/commands/{id}', [BotMonitorController::class, 'updateCommand'])->name('bot-monitor.commands.update');
        Route::delete('/bot-monitor/commands/{id}', [BotMonitorController::class, 'destroyCommand'])->name('bot-monitor.commands.destroy');
        Route::delete('/bot-monitor/logs', [BotMonitorController::class, 'clearLogs'])->name('bot-monitor.logs.clear');
    });

    Route::middleware('rbac:menu,discord-logs')->group(function () {
        Route::get('/discord/logs', [DiscordActivityController::class, 'index'])->name('discord.logs.index');
        Route::post('/discord/logs/sync', [DiscordActivityController::class, 'sync'])->name('discord.logs.sync');
        Route::post('/discord/logs/restart-bot', [DiscordActivityController::class, 'restartBot'])->name('discord.logs.restart-bot');
        Route::delete('/discord/logs/clear', [DiscordActivityController::class, 'clear'])->name('discord.logs.clear');
    });

    Route::middleware('rbac:menu,discord-hooks')->group(function () {
        Route::get('/discord/hooks', [DiscordHookController::class, 'index'])->name('discord.hooks.index');
        Route::post('/discord/hooks', [DiscordHookController::class, 'store'])->name('discord.hooks.store');
        Route::put('/discord/hooks/{id}', [DiscordHookController::class, 'update'])->name('discord.hooks.update');
        Route::post('/discord/hooks/{id}/toggle', [DiscordHookController::class, 'toggle'])->name('discord.hooks.toggle');
        Route::post('/discord/hooks/{id}/test', [DiscordHookController::class, 'test'])->name('discord.hooks.test');
        Route::post('/discord/hooks/restart-bot', [DiscordHookController::class, 'restartBot'])->name('discord.hooks.restart-bot');
        Route::delete('/discord/hooks/logs/clear', [DiscordHookController::class, 'clearLogs'])->name('discord.hooks.logs.clear');
        Route::delete('/discord/hooks/{id}', [DiscordHookController::class, 'destroy'])->name('discord.hooks.destroy');

        // Custom Events (Incoming Webhook / Scheduled Cron / Manual Trigger)
        Route::post('/discord/hooks/custom-events', [DiscordHookController::class, 'storeCustomEvent'])->name('discord.hooks.custom-events.store');
        Route::post('/discord/hooks/custom-events/run-scheduled', [DiscordHookController::class, 'runScheduledNow'])->name('discord.hooks.custom-events.run-scheduled');
        Route::put('/discord/hooks/custom-events/{id}', [DiscordHookController::class, 'updateCustomEvent'])->name('discord.hooks.custom-events.update');
        Route::post('/discord/hooks/custom-events/{id}/trigger', [DiscordHookController::class, 'triggerCustomEvent'])->name('discord.hooks.custom-events.trigger');
        Route::delete('/discord/hooks/custom-events/{id}', [DiscordHookController::class, 'destroyCustomEvent'])->name('discord.hooks.custom-events.destroy');
    });

    Route::middleware('rbac:menu,discord-members')->group(function () {
        Route::get('/discord/members', [DiscordManagementController::class, 'members'])->name('discord.members');
        Route::post('/discord/members/sync', [DiscordManagementController::class, 'syncUsers'])->name('discord.members.sync');
        Route::post('/discord/members/{userId}/roles', [DiscordManagementController::class, 'assignMemberRole']);
        Route::delete('/discord/members/{userId}/roles/{roleId}', [DiscordManagementController::class, 'removeMemberRole']);
        Route::put('/discord/members/{userId}/nickname', [DiscordManagementController::class, 'updateNickname']);
        Route::post('/discord/members/{userId}/timeout', [DiscordManagementController::class, 'timeoutMember']);
        Route::post('/discord/members/{userId}/kick', [DiscordManagementController::class, 'kickMember']);
        Route::post('/discord/members/{userId}/ban', [DiscordManagementController::class, 'banMember']);
    });

    Route::middleware('rbac:menu,channels')->group(function () {
        Route::get('/channels', [DiscordManagementController::class, 'channels'])->name('channels.index');
        Route::post('/channels', [DiscordManagementController::class, 'storeChannel']);
        Route::put('/channels/{channelId}', [DiscordManagementController::class, 'updateChannel']);
        Route::delete('/channels/{channelId}', [DiscordManagementController::class, 'destroyChannel']);
        Route::post('/channels/{channelId}/messages', [DiscordManagementController::class, 'sendMessage']);
        Route::patch('/channels/{channelId}/messages/{messageId}', [DiscordManagementController::class, 'editMessage']);
        Route::delete('/channels/{channelId}/messages/{messageId}', [DiscordManagementController::class, 'deleteMessage']);
        Route::post('/channels/{channelId}/messages/{messageId}/reactions', [DiscordManagementController::class, 'toggleReaction']);
        Route::post('/channels/{channelId}/messages/{messageId}/pin', [DiscordManagementController::class, 'pinMessage']);
        Route::delete('/channels/{channelId}/messages/{messageId}/pin', [DiscordManagementController::class, 'unpinMessage']);
        Route::post('/channels/{channelId}/purge', [DiscordManagementController::class, 'purgeMessages']);
    });

    // ─── CLAN OPERATIONS ────────────────────────────────────────────────────
    // Clan Members (/members)
    Route::middleware('rbac:menu,members')->group(function () {
        Route::get('/members', [ClanController::class, 'members'])->name('members.index');
        Route::post('/members', [ClanController::class, 'storePlayer'])->name('members.store');
        Route::put('/members/{playerId}', [ClanController::class, 'updatePlayer'])->name('members.update');
        Route::delete('/members/{playerId}', [ClanController::class, 'destroyPlayer'])->name('members.destroy');
    });

    // Clan: Ships
    Route::middleware('rbac:menu,ships')->group(function () {
        Route::get('/ships', [ClanController::class, 'ships'])->name('ships.index');
        Route::post('/ships', [ClanController::class, 'storeShip']);
        Route::put('/ships/{id}', [ClanController::class, 'updateShip']);
        Route::delete('/ships/{id}', [ClanController::class, 'destroyShip']);
    });

    // Clan: Battle Records
    Route::middleware('rbac:menu,records')->group(function () {
        Route::get('/records', [ClanController::class, 'records'])->name('records.index');
        Route::post('/records/sync-leaderboards', [ClanController::class, 'syncRecordLeaderboards']);
        Route::delete('/records/{id}', [ClanController::class, 'destroyRecord']);
    });

    // Clan: Teams
    Route::middleware('rbac:menu,teams')->group(function () {
        Route::get('/teams', [ClanController::class, 'teams'])->name('teams.index');
        Route::post('/teams', [ClanController::class, 'storeTeam']);
        Route::delete('/teams/{teamId}', [ClanController::class, 'destroyTeam']);
        Route::post('/teams/{teamId}/members', [ClanController::class, 'addTeamMember']);
        Route::delete('/teams/{teamId}/members/{playerId}', [ClanController::class, 'removeTeamMember']);
    });

    // Clan: Wars
    Route::middleware('rbac:menu,wars')->group(function () {
        Route::get('/wars', [ClanController::class, 'wars'])->name('wars.index');
        Route::post('/wars', [ClanController::class, 'storeWar']);
        Route::put('/wars/{warId}', [ClanController::class, 'updateWar']);
        Route::delete('/wars/{warId}', [ClanController::class, 'destroyWar']);
    });

    // Clan: Seasons & Rank History
    Route::middleware('rbac:menu,seasons')->group(function () {
        Route::get('/seasons', [ClanController::class, 'seasons'])->name('seasons.index');
        Route::post('/seasons', [ClanController::class, 'storeSeason']);
        Route::delete('/seasons/ranks/{id}', [ClanController::class, 'destroyRankSubmission']);
    });

    // ─── SYSTEM SETTINGS & NOTIFICATIONS ────────────────────────────────────
    Route::middleware('rbac:menu,settings')->group(function () {
        Route::get('/settings', [DashboardController::class, 'settings'])->name('settings');
        Route::post('/settings/branding', [BillingController::class, 'updateBranding'])->name('settings.branding');
    });

    Route::patch('/notifications/{id}/read', [ClanController::class, 'markNotificationRead']);
    Route::post('/notifications/mark-all-read', [ClanController::class, 'markAllNotificationsRead']);
    Route::delete('/notifications/{id}', [ClanController::class, 'destroyNotification']);
    Route::post('/notifications/clear-all', [ClanController::class, 'clearReadNotifications']);
});
