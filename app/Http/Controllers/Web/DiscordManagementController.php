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

    public function members(
        Request $request,
        DiscordRestService $discord,
        \App\Services\DepartemenContext $depContext,
        \App\Services\Discord\BotConfigService $botConfig
    ) {
        $depId = $depContext->currentId();
        $servers = $botConfig->activeServersForSelector($discord);
        $requestedGuild = (string) $request->query('guild', '');
        $activeGuildId = $botConfig->resolveSelectedGuildId($requestedGuild !== '' ? $requestedGuild : null, $discord);

        $clanMemberDiscordIds = \App\Models\VerifiedPlayer::whereNotNull('discord_users_id')
            ->pluck('discord_users_id')
            ->toArray();

        $fetchLiveMembers = function () use ($discord, $activeGuildId, $depId) {
            $liveMembers = ($discord->isConfigured() && $activeGuildId)
                ? $discord->getAllMembers($activeGuildId)
                : [];

            if (!empty($liveMembers)) {
                $syncKey = 'discord_members_synced:' . ($depId ?: 'all') . ':' . ($activeGuildId ?: 'default');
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

                return collect($liveMembers)->values()->toArray();
            }

            return DiscordUser::orderBy('created_at', 'desc')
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
        };

        return Inertia::render('Discord/Members', [
            'servers' => $servers,
            'activeGuildId' => $activeGuildId,
            'clanMemberDiscordIds' => $clanMemberDiscordIds,
            'members' => Inertia::defer($fetchLiveMembers, 'discord_members'),
            'roles' => Inertia::defer(fn () => collect($activeGuildId ? $discord->getRoles($activeGuildId) : [])
                ->filter(fn ($r) => ($r['name'] ?? '') !== '@everyone')
                ->values()
                ->toArray(), 'discord_members'),
            'discordError' => Inertia::defer(fn () => $discord->getLastError(), 'discord_members'),
        ]);
    }

    public function assignMemberRole(Request $request, string $userId, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'role_id' => ['required', 'string'],
            'guild_id' => ['nullable', 'string'],
        ]);
        $ok = $discord->assignMemberRole($userId, $validated['role_id'], $validated['guild_id'] ?? null);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Role assigned to member.' : 'Failed to assign Discord role.');
    }

    public function removeMemberRole(Request $request, string $userId, string $roleId, DiscordRestService $discord)
    {
        $guildId = $request->query('guild_id') ?: $request->input('guild_id');
        $ok = $discord->removeMemberRole($userId, $roleId, $guildId ?: null);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Role removed from member.' : 'Failed to remove Discord role.');
    }

    public function updateNickname(Request $request, string $userId, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'nickname' => ['nullable', 'string', 'max:32'],
            'guild_id' => ['nullable', 'string'],
        ]);
        $ok = $discord->setMemberNickname($userId, $validated['nickname'] ?? null, $validated['guild_id'] ?? null);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Nickname updated.' : 'Failed to update nickname.');
    }

    public function timeoutMember(Request $request, string $userId, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'duration_minutes' => ['nullable', 'integer', 'min:0', 'max:40320'],
            'reason' => ['nullable', 'string', 'max:255'],
            'guild_id' => ['nullable', 'string'],
        ]);
        $mins = (int) ($validated['duration_minutes'] ?? 0);
        $ok = $discord->timeoutMember($userId, $mins > 0 ? $mins : null, $validated['reason'] ?? null, $validated['guild_id'] ?? null);
        return back()->with($ok ? 'success' : 'error', $ok ? ($mins > 0 ? "Member timed out for {$mins}m." : 'Member timeout cleared.') : 'Timeout action failed.');
    }

    public function kickMember(Request $request, string $userId, DiscordRestService $discord)
    {
        $ok = $discord->kickMember($userId, $request->input('reason'), $request->input('guild_id') ?: null);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Member kicked from server.' : 'Failed to kick member.');
    }

    public function banMember(Request $request, string $userId, DiscordRestService $discord)
    {
        $ok = $discord->banMember($userId, $request->input('reason'), $request->input('guild_id') ?: null);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Member banned from server.' : 'Failed to ban member.');
    }

    // ─── CHANNELS & CHAT ─────────────────────────────────────────────────────

    public function channels(
        Request $request,
        DiscordRestService $discord,
        \App\Services\Discord\BotConfigService $botConfig
    ) {
        $forceRefresh = $request->boolean('refresh');
        if ($forceRefresh) {
            $botConfig->clearDiscordCache();
        }

        $guilds = $botConfig->activeServersForSelector($discord);
        $requestedGuild = (string) $request->query('guild', '');
        $activeGuildId = $botConfig->resolveSelectedGuildId($requestedGuild !== '' ? $requestedGuild : null, $discord);

        if ($forceRefresh && $activeGuildId) {
            $discord->forgetGuildCache($activeGuildId);
        }

        $requestedChannelId = $request->query('channel');
        if ($forceRefresh && is_string($requestedChannelId) && $requestedChannelId !== '') {
            $discord->forgetChannelMessagesCache($requestedChannelId);
        }

        $beforeMessageId = trim((string) $request->query('before', ''));

        $resolveActiveChannelId = function () use ($requestedChannelId, $activeGuildId, $discord, $forceRefresh): ?string {
            if (is_string($requestedChannelId) && $requestedChannelId !== '') {
                return $requestedChannelId;
            }
            $channels = $activeGuildId ? $discord->getChannels($activeGuildId, $forceRefresh) : [];
            $firstMessageable = collect($channels)->first(fn ($c) => in_array((int) $c['type'], [0, 5], true));
            return $firstMessageable['id'] ?? null;
        };

        $botUserRaw = $discord->isConfigured() ? $discord->getBotUser() : null;
        $botUser = is_array($botUserRaw) && !empty($botUserRaw['id'])
            ? [
                'id' => (string) $botUserRaw['id'],
                'username' => (string) ($botUserRaw['username'] ?? 'Bot'),
                'displayName' => (string) ($botUserRaw['global_name'] ?? $botUserRaw['username'] ?? 'Bot'),
                'avatar' => DiscordRestService::avatarUrl($botUserRaw),
            ]
            : null;

        return Inertia::render('Channels/Index', [
            'guilds' => $guilds,
            'activeGuildId' => $activeGuildId,
            'botUser' => $botUser,
            'channels' => Inertia::defer(
                fn () => $activeGuildId ? $discord->getChannels($activeGuildId, $forceRefresh) : [],
                'discord_channels'
            ),
            'activeChannelId' => Inertia::defer($resolveActiveChannelId, 'discord_channels'),
            'messages' => Inertia::defer(function () use ($resolveActiveChannelId, $discord, $forceRefresh) {
                $channelId = $resolveActiveChannelId();
                return $channelId ? $discord->getChannelMessages($channelId, 50, $forceRefresh) : [];
            }, 'discord_channels'),
            'discordError' => Inertia::defer(fn () => $discord->getLastError(), 'discord_channels'),
            'olderMessages' => $beforeMessageId !== ''
                ? function () use ($resolveActiveChannelId, $discord, $beforeMessageId) {
                    $channelId = $resolveActiveChannelId();
                    return $channelId ? $discord->getChannelMessages($channelId, 50, true, $beforeMessageId) : [];
                }
                : null,
            'roles' => Inertia::defer(function () use ($activeGuildId, $discord, $forceRefresh) {
                if (!$activeGuildId || !$discord->isConfigured()) {
                    return [];
                }
                return collect($discord->getRoles($activeGuildId, $forceRefresh))
                    ->map(fn ($r) => [
                        'id' => (string) ($r['id'] ?? ''),
                        'name' => (string) ($r['name'] ?? ''),
                        'color' => (string) ($r['color'] ?? '#99AAB5'),
                        'position' => (int) ($r['position'] ?? 0),
                        'hoist' => (bool) ($r['hoist'] ?? false),
                        'mentionable' => (bool) ($r['mentionable'] ?? false),
                    ])
                    ->values()
                    ->toArray();
            }, 'discord_channel_meta'),
            'members' => Inertia::defer(function () use ($activeGuildId, $discord, $forceRefresh) {
                if (!$activeGuildId || !$discord->isConfigured()) {
                    return [];
                }
                $rolesById = collect($discord->getRoles($activeGuildId, $forceRefresh))->keyBy('id');
                return collect($discord->getAllMembers($activeGuildId, 20, $forceRefresh))
                    ->map(function ($m) use ($rolesById) {
                        $roleObjs = collect($m['roles'] ?? [])
                            ->map(fn ($mr) => $rolesById->get((string) ($mr['id'] ?? '')) ?? $mr)
                            ->filter()
                            ->sortByDesc(fn ($r) => (int) ($r['position'] ?? 0))
                            ->values();

                        $coloredRole = $roleObjs->first(fn ($r) => !empty($r['color']) && strtoupper((string) $r['color']) !== '#99AAB5');
                        $hoistedRole = $roleObjs->first(fn ($r) => !empty($r['hoist']));

                        return [
                            'id' => (string) ($m['id'] ?? ''),
                            'username' => (string) ($m['username'] ?? 'unknown'),
                            'displayName' => (string) ($m['displayName'] ?? $m['username'] ?? 'Unknown'),
                            'avatar' => (string) ($m['avatar'] ?? 'https://cdn.discordapp.com/embed/avatars/0.png'),
                            'isBot' => (bool) ($m['isBot'] ?? false),
                            'roles' => $roleObjs->map(fn ($r) => [
                                'id' => (string) ($r['id'] ?? ''),
                                'name' => (string) ($r['name'] ?? ''),
                                'color' => (string) ($r['color'] ?? '#99AAB5'),
                                'position' => (int) ($r['position'] ?? 0),
                                'hoist' => (bool) ($r['hoist'] ?? false),
                            ])->toArray(),
                            'topRoleColor' => $coloredRole['color'] ?? null,
                            'topRoleName' => $hoistedRole['name'] ?? null,
                            'topRolePosition' => (int) ($hoistedRole['position'] ?? 0),
                        ];
                    })
                    ->values()
                    ->toArray();
            }, 'discord_channel_meta'),
            'customEmojis' => Inertia::defer(
                fn () => ($activeGuildId && $discord->isConfigured()) ? $discord->getGuildEmojis($activeGuildId, $forceRefresh) : [],
                'discord_channel_meta'
            ),
            'pinnedMessages' => Inertia::defer(function () use ($resolveActiveChannelId, $discord, $forceRefresh) {
                $channelId = $resolveActiveChannelId();
                return $channelId ? $discord->getPinnedMessages($channelId, $forceRefresh) : [];
            }, 'discord_channel_meta'),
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
            'reply_to_message_id' => ['nullable', 'string', 'max:64'],
            'reply_ping' => ['nullable', 'boolean'],
            'files' => ['nullable', 'array', 'max:5'],
            'files.*' => ['file', 'max:8192'],
        ]);

        $files = $request->file('files', []);
        if (!is_array($files)) {
            $files = $files ? [$files] : [];
        }

        if (empty($validated['content']) && empty($validated['embed']) && count($files) === 0) {
            return back()->with('error', 'Message content, embed, or attachment is required.');
        }

        $sent = $discord->sendChannelMessage($channelId, $validated, $files);
        return back()->with($sent ? 'success' : 'error', $sent ? 'Message sent to Discord.' : ($discord->getLastError() ?: 'Failed to send message.'));
    }

    public function editMessage(Request $request, string $channelId, string $messageId, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'content' => ['required', 'string', 'max:2000'],
        ]);

        $updated = $discord->editChannelMessage($channelId, $messageId, $validated);
        return back()->with($updated ? 'success' : 'error', $updated ? 'Message updated.' : ($discord->getLastError() ?: 'Failed to edit message.'));
    }

    public function deleteMessage(string $channelId, string $messageId, DiscordRestService $discord)
    {
        $ok = $discord->deleteChannelMessage($channelId, $messageId);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Message deleted.' : 'Failed to delete message.');
    }

    public function toggleReaction(Request $request, string $channelId, string $messageId, DiscordRestService $discord)
    {
        $validated = $request->validate([
            'emoji' => ['required', 'string', 'max:128'],
            'action' => ['required', 'in:add,remove'],
        ]);

        $ok = $validated['action'] === 'remove'
            ? $discord->removeMessageReaction($channelId, $messageId, $validated['emoji'])
            : $discord->addMessageReaction($channelId, $messageId, $validated['emoji']);

        return back()->with($ok ? 'success' : 'error', $ok ? 'Reaction updated.' : ($discord->getLastError() ?: 'Failed to update reaction.'));
    }

    public function pinMessage(string $channelId, string $messageId, DiscordRestService $discord)
    {
        $ok = $discord->pinChannelMessage($channelId, $messageId);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Message pinned.' : ($discord->getLastError() ?: 'Failed to pin message.'));
    }

    public function unpinMessage(string $channelId, string $messageId, DiscordRestService $discord)
    {
        $ok = $discord->unpinChannelMessage($channelId, $messageId);
        return back()->with($ok ? 'success' : 'error', $ok ? 'Message unpinned.' : ($discord->getLastError() ?: 'Failed to unpin message.'));
    }

    public function purgeMessages(Request $request, string $channelId, DiscordRestService $discord)
    {
        $count = min(max((int) $request->input('count', 10), 1), 100);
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

        $requestedGuildId = $request->input('guild_id') ?: null;
        $count = $this->syncMembersIntoDb($discord, $depId, $requestedGuildId);

        if ($count === 0 && $discord->getLastError()) {
            return back()->with('error', $discord->getLastError());
        }

        return back()->with('success', "Berhasil sinkronisasi {$count} Discord user dari server Discord.");
    }

    private function syncMembersIntoDb(DiscordRestService $discord, ?string $departemenId, ?string $explicitGuildId = null): int
    {
        $synced = 0;

        try {
            $targetGuildIds = [];
            if ($explicitGuildId && \App\Services\Discord\BotConfigService::isValidSnowflake($explicitGuildId)) {
                $targetGuildIds = [trim($explicitGuildId)];
            } else {
                $servers = app(\App\Services\Discord\BotConfigService::class)->activeServersForSelector($discord);
                $targetGuildIds = array_column($servers, 'id');
                if (empty($targetGuildIds) && ($fallback = $discord->getGuildId())) {
                    $targetGuildIds = [$fallback];
                }
            }

            foreach ($targetGuildIds as $guildId) {
                foreach ($discord->getAllMembers($guildId, 20, true) as $m) {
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
