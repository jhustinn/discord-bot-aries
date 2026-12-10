<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\DiscordUser;
use App\Services\Discord\DiscordRestService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class DiscordManagementController extends Controller
{
    // ─── DISCORD MEMBERS & MODERATION (/discord/members) ─────────────────────

    public function members(Request $request, DiscordRestService $discord, \App\Services\DepartemenContext $depContext)
    {
        $depId = $depContext->currentId();
        $liveMembers = $discord->isConfigured() ? $discord->getAllMembers() : [];

        // Sync live Discord members into discord.discord_users cache table
        if (!empty($liveMembers)) {
            $syncKey = 'discord_members_synced:' . ($depId ?: 'all');
            if (!\Illuminate\Support\Facades\Cache::has($syncKey)) {
                foreach ($liveMembers as $m) {
                    if (empty($m['id'])) {
                        continue;
                    }
                    DiscordUser::withoutGlobalScope('departemen')->updateOrCreate(
                        ['discord_users_id' => (string) $m['id']],
                        [
                            'global_departemen_id' => $depId,
                            'username' => $m['username'] ?? (string) $m['id'],
                            'global_name' => $m['displayName'] ?? null,
                            'avatar' => $m['avatar'] ?? null,
                            'is_bot' => (bool) ($m['isBot'] ?? false),
                            'joined_at' => !empty($m['joinedAt']) ? $m['joinedAt'] : now(),
                        ]
                    );
                }
                \Illuminate\Support\Facades\Cache::put($syncKey, true, 300);
            }
        }

        // If live list is empty (e.g. bot offline/not configured), fall back to stored discord.discord_users
        $members = !empty($liveMembers)
            ? collect($liveMembers)->values()->toArray()
            : DiscordUser::orderBy('created_at', 'desc')
                ->get()
                ->map(fn ($u) => [
                    'id' => $u->discord_users_id,
                    'username' => $u->username,
                    'displayName' => $u->global_name ?: $u->username,
                    'avatar' => $u->avatar ?: 'https://cdn.discordapp.com/embed/avatars/0.png',
                    'joinedAt' => $u->joined_at?->toIso8601String() ?? $u->created_at?->toIso8601String(),
                    'roles' => [],
                    'isBot' => (bool) $u->is_bot,
                    'timedOutUntil' => null,
                ])
                ->values()
                ->toArray();

        $roles = collect($discord->getRoles())
            ->filter(fn ($r) => ($r['name'] ?? '') !== '@everyone')
            ->values()
            ->toArray();

        $clanMemberDiscordIds = \App\Models\VerifiedPlayer::whereNotNull('discord_users_id')
            ->pluck('discord_users_id')
            ->toArray();

        return Inertia::render('Discord/Members', [
            'members' => $members,
            'roles' => $roles,
            'clanMemberDiscordIds' => $clanMemberDiscordIds,
            'discordError' => $discord->getLastError(),
        ]);
    }

    public function assignMemberRole(Request $request, string $userId, DiscordRestService $discord)
    {
        $validated = $request->validate(['role_id' => ['required', 'string']]);
        $ok = $discord->assignMemberRole($userId, $validated['role_id']);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Role assigned to member.' : 'Failed to assign Discord role.');
    }

    public function removeMemberRole(string $userId, string $roleId, DiscordRestService $discord)
    {
        $ok = $discord->removeMemberRole($userId, $roleId);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Role removed from member.' : 'Failed to remove Discord role.');
    }

    public function updateNickname(Request $request, string $userId, DiscordRestService $discord)
    {
        $validated = $request->validate(['nickname' => ['nullable', 'string', 'max:32']]);
        $ok = $discord->setMemberNickname($userId, $validated['nickname'] ?? null);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Nickname updated.' : 'Failed to update nickname.');
    }

    public function timeoutMember(Request $request, string $userId, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'duration_minutes' => ['nullable', 'integer', 'min:0', 'max:40320'],
            'reason' => ['nullable', 'string', 'max:255'],
        ]);
        $mins = (int) ($validated['duration_minutes'] ?? 0);
        $ok = $discord->timeoutMember($userId, $mins > 0 ? $mins : null, $validated['reason'] ?? null);
        return back()->with($ok ? 'success' : 'error', $ok ? ($mins > 0 ? "Member timed out for {$mins}m." : 'Member timeout cleared.') : 'Timeout action failed.');
    }

    public function kickMember(Request $request, string $userId, DiscordRestService $discord)
    {
        $ok = $discord->kickMember($userId, $request->input('reason'));
        return back()->with($ok ? 'success' : 'error', $ok ? 'Member kicked from server.' : 'Failed to kick member.');
    }

    public function banMember(Request $request, string $userId, DiscordRestService $discord)
    {
        $ok = $discord->banMember($userId, $request->input('reason'));
        return back()->with($ok ? 'success' : 'error', $ok ? 'Member banned from server.' : 'Failed to ban member.');
    }

    // ─── CHANNELS & CHAT ─────────────────────────────────────────────────────

    public function channels(Request $request, DiscordRestService $discord)
    {
        if ($request->boolean('refresh')) {
            \Illuminate\Support\Facades\Cache::forget('discord_bot_guilds');
            \Illuminate\Support\Facades\Cache::forget('discord_default_guild_id');
        }

        $guilds = $discord->getBotGuilds();
        $requestedGuild = $request->query('guild');
        $activeGuildId = $requestedGuild ?: $discord->getGuildId();

        // If configured guild_id isn't in bot's guild list, auto-fallback to first actual guild
        $guildWarning = null;
        if (!empty($guilds)) {
            $guildIds = collect($guilds)->pluck('id')->all();
            if (!$activeGuildId || !in_array((string) $activeGuildId, $guildIds, true)) {
                if ($activeGuildId) {
                    $guildWarning = "Configured Guild ID ({$activeGuildId}) tidak ditemukan di daftar server bot. Otomatis menampilkan server: {$guilds[0]['name']}.";
                }
                $activeGuildId = (string) $guilds[0]['id'];
            }
        }

        $channels = $activeGuildId ? $discord->getChannels($activeGuildId) : [];
        $discordError = $discord->getLastError() ?: $guildWarning;

        $activeChannelId = $request->query('channel');
        if (!$activeChannelId) {
            $firstMessageable = collect($channels)->first(fn ($c) => in_array((int) $c['type'], [0, 5], true));
            $activeChannelId = $firstMessageable['id'] ?? null;
        }

        $messages = $activeChannelId ? $discord->getChannelMessages($activeChannelId, 50) : [];

        return Inertia::render('Channels/Index', [
            'guilds' => $guilds,
            'activeGuildId' => $activeGuildId,
            'channels' => $channels,
            'activeChannelId' => $activeChannelId,
            'messages' => $messages,
            'discordError' => $discordError,
        ]);
    }

    public function storeChannel(Request $request, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'type' => ['nullable', 'integer'],
            'parent_id' => ['nullable', 'string'],
            'guild_id' => ['nullable', 'string'],
            'topic' => ['nullable', 'string', 'max:1024'],
        ]);

        $created = $discord->createChannel([
            'name' => $validated['name'],
            'type' => $validated['type'] ?? 0,
            'parentId' => $validated['parent_id'] ?? null,
            'topic' => $validated['topic'] ?? '',
        ], $validated['guild_id'] ?? null);

        return back()->with($created ? 'success' : 'error', $created ? "Channel #{$validated['name']} created." : 'Failed to create channel.');
    }

    public function updateChannel(Request $request, string $channelId, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:100'],
            'topic' => ['nullable', 'string', 'max:1024'],
            'rate_limit_per_user' => ['nullable', 'integer', 'min:0', 'max:21600'],
        ]);

        $ok = $discord->updateChannel($channelId, [
            'name' => $validated['name'] ?? null,
            'topic' => $validated['topic'] ?? '',
            'rateLimitPerUser' => $validated['rate_limit_per_user'] ?? 0,
        ]);

        return back()->with($ok ? 'success' : 'error', $ok ? 'Channel updated.' : 'Failed to update channel.');
    }

    public function destroyChannel(string $channelId, DiscordRestService $discord)
    {
        $ok = $discord->deleteChannel($channelId);
        return redirect('/channels')->with($ok ? 'success' : 'error', $ok ? 'Channel deleted.' : 'Failed to delete channel.');
    }

    public function sendMessage(Request $request, string $channelId, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'content' => ['nullable', 'string', 'max:2000'],
            'embed' => ['nullable', 'array'],
        ]);

        if (empty($validated['content']) && empty($validated['embed'])) {
            return back()->with('error', 'Message content or embed is required.');
        }

        $sent = $discord->sendChannelMessage($channelId, $validated);
        return back()->with($sent ? 'success' : 'error', $sent ? 'Message sent to Discord.' : 'Failed to send message.');
    }

    public function deleteMessage(string $channelId, string $messageId, DiscordRestService $discord)
    {
        $ok = $discord->deleteChannelMessage($channelId, $messageId);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Message deleted.' : 'Failed to delete message.');
    }

    public function purgeMessages(Request $request, string $channelId, DiscordRestService $discord)
    {
        $count = (int) $request->input('count', 10);
        $deleted = $discord->purgeChannelMessages($channelId, $count);
        return back()->with('success', "Purged {$deleted} recent message(s).");
    }

    // ─── DISCORD USERS ───────────────────────────────────────────────────────

    public function users(Request $request, DiscordRestService $discord, \App\Services\DepartemenContext $depContext)
    {
        $authUser = $request->user();
        $isSuperAdmin = $authUser?->isSuperAdmin() ?? false;
        $selectedDepartemenId = $isSuperAdmin
            ? (string) $request->query('departemen', '')
            : (string) ($authUser?->global_departemen_id ?? '');

        $query = DiscordUser::withoutGlobalScope('departemen')
            ->with('departemen')
            ->orderBy('created_at', 'desc');

        if ($selectedDepartemenId !== '') {
            $query->where('global_departemen_id', $selectedDepartemenId);
        }

        // Auto-sync from Discord server every 5 minutes (or immediately if empty)
        $targetDepId = $selectedDepartemenId ?: $depContext->currentId();
        $syncCacheKey = 'discord_users_autosynced:' . ($targetDepId ?: 'all');
        if ($discord->isConfigured() && ($query->count() === 0 || !\Illuminate\Support\Facades\Cache::has($syncCacheKey))) {
            $this->syncMembersIntoDb($discord, $targetDepId);
            \Illuminate\Support\Facades\Cache::put($syncCacheKey, true, 300);
        }

        $users = $query->get()
            ->map(fn ($u) => [
                'user_id' => $u->discord_users_id,
                'username' => $u->username,
                'global_name' => $u->global_name,
                'avatar' => $u->avatar,
                'is_bot' => (bool) $u->is_bot,
                'departemen' => $u->departemen ? [
                    'global_departemen_id' => $u->departemen->global_departemen_id,
                    'code' => $u->departemen->code,
                    'name' => $u->departemen->name,
                ] : null,
                'joined_at' => $u->joined_at?->toIso8601String() ?? $u->created_at?->toIso8601String(),
            ])
            ->values();

        $departemens = $isSuperAdmin
            ? \App\Models\GlobalDepartemen::orderBy('is_default', 'desc')->orderBy('name')->get()->map(fn ($d) => [
                'global_departemen_id' => $d->global_departemen_id,
                'code' => $d->code,
                'name' => $d->name,
                'is_default' => (bool) $d->is_default,
            ])->values()
            : [];

        return Inertia::render('DiscordUsers/Index', [
            'users' => $users,
            'departemens' => $departemens,
            'selectedDepartemenId' => $selectedDepartemenId,
            'canFilterDepartemen' => $isSuperAdmin,
            'discordError' => $discord->getLastError(),
        ]);
    }

    public function syncUsers(Request $request, DiscordRestService $discord, \App\Services\DepartemenContext $depContext)
    {
        $authUser = $request->user();
        $depId = ($authUser && $authUser->isSuperAdmin())
            ? ((string) $request->input('global_departemen_id') ?: $depContext->currentId())
            : $authUser?->global_departemen_id;

        $count = $this->syncMembersIntoDb($discord, $depId);

        if ($count === 0 && $discord->getLastError()) {
            return back()->with('error', $discord->getLastError());
        }

        return back()->with('success', "Berhasil sinkronisasi {$count} Discord user dari server Discord.");
    }

    private function syncMembersIntoDb(DiscordRestService $discord, ?string $departemenId): int
    {
        $synced = 0;

        try {
            $guilds = $discord->getBotGuilds();
            $configuredGuildId = $discord->getGuildId();

            $targetGuildIds = [];
            if (!empty($guilds)) {
                $availableIds = collect($guilds)->pluck('id')->map(fn ($id) => (string) $id)->all();
                if ($configuredGuildId && in_array((string) $configuredGuildId, $availableIds, true)) {
                    $targetGuildIds = [(string) $configuredGuildId];
                } else {
                    // Sync ALL guilds the bot belongs to so no server user is missed
                    $targetGuildIds = $availableIds;
                }
            } elseif ($configuredGuildId) {
                $targetGuildIds = [(string) $configuredGuildId];
            }

            foreach ($targetGuildIds as $guildId) {
                foreach ($discord->getAllMembers($guildId) as $m) {
                    $uid = (string) ($m['id'] ?? '');
                    if ($uid === '') {
                        continue;
                    }
                    DiscordUser::withoutGlobalScope('departemen')->updateOrCreate(
                        ['discord_users_id' => $uid],
                        [
                            'global_departemen_id' => $departemenId,
                            'username' => $m['username'] ?? $uid,
                            'global_name' => $m['displayName'] ?? null,
                            'avatar' => $m['avatar'] ?? null,
                            'is_bot' => (bool) ($m['isBot'] ?? false),
                            'joined_at' => !empty($m['joinedAt']) ? $m['joinedAt'] : now(),
                        ]
                    );
                    $synced++;
                }
            }
        } catch (\Throwable) {
            // Keep graceful fallback
        }

        return $synced;
    }
}
