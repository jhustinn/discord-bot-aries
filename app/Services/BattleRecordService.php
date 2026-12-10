<?php

namespace App\Services;

use App\Models\BattleRecord;
use App\Models\DiscordUser;
use App\Models\Ship;
use App\Models\VerifiedPlayer;
use App\Services\Discord\DiscordRestService;

class BattleRecordService
{
    public const SHIP_CLASSES = [
        'frigates' => ['name' => 'Frigates', 'icon' => '🚢', 'channelName' => 'frigates'],
        'destroyers' => ['name' => 'Destroyers', 'icon' => '⚔️', 'channelName' => 'destroyers'],
        'cruisers' => ['name' => 'Cruisers', 'icon' => '🛡️', 'channelName' => 'cruisers'],
        'battleships' => ['name' => 'Battleships', 'icon' => '💥', 'channelName' => 'battleships'],
        'submarines' => ['name' => 'Submarines', 'icon' => '🦈', 'channelName' => 'submarines'],
        'carriers' => ['name' => 'Aircraft Carriers', 'icon' => '✈️', 'channelName' => 'carriers'],
        'assault-carriers' => ['name' => 'Assault Carriers', 'icon' => '🦅', 'channelName' => 'assault-carriers'],
        'ekranoplan' => ['name' => 'Ekranoplan', 'icon' => '🚀', 'channelName' => 'ekranoplan'],
        'hovercrafts' => ['name' => 'Hovercrafts', 'icon' => '💨', 'channelName' => 'hovercrafts'],
        'assault-landing-ships' => ['name' => 'Assault Landing Ships', 'icon' => '🏝️', 'channelName' => 'assault-landing-ships'],
    ];

    public function saveRecord(array $data): array
    {
        $previousBest = BattleRecord::where('ship_name', $data['ship_name'])
            ->where('status', 'APPROVED')
            ->orderBy('damage', 'desc')
            ->first();

        $damage = (int) $data['damage'];
        $isNewClanRecord = !$previousBest || $damage > (int) $previousBest->damage;

        if ($isNewClanRecord && $previousBest) {
            BattleRecord::where('ship_name', $data['ship_name'])
                ->where('is_ship_record', true)
                ->update(['is_ship_record' => false]);
        }

        $discordUserId = (string) ($data['discord_users_id'] ?? $data['discord_user_id'] ?? '');
        if ($discordUserId !== '') {
            DiscordUser::firstOrCreate(
                ['discord_users_id' => $discordUserId],
                ['username' => $data['player_name'] ?? 'Unknown Sailor', 'is_verified' => false]
            );
        }

        $playerId = $data['verification_players_id'] ?? $data['player_id'] ?? null;
        if ($playerId && !VerifiedPlayer::where('verification_players_id', $playerId)->exists()) {
            $playerId = null;
        }

        $ship = !empty($data['game_ships_id'])
            ? Ship::find($data['game_ships_id'])
            : Ship::whereRaw('LOWER(name) = ?', [strtolower((string) $data['ship_name'])])->first();

        $record = BattleRecord::create([
            'discord_users_id' => $discordUserId,
            'verification_players_id' => $playerId,
            'game_ships_id' => $ship?->game_ships_id,
            'player_name' => $data['player_name'] ?? 'Unknown Sailor',
            'ship_name' => $data['ship_name'],
            'ship_class' => $data['ship_class'] ?? ($ship?->class ?? 'frigates'),
            'damage' => $damage,
            'kills' => (int) ($data['kills'] ?? 0),
            'assists' => (int) ($data['assists'] ?? 0),
            'map_name' => $data['map_name'] ?? 'Unknown Map',
            'game_mode' => $data['game_mode'] ?? 'Random Battle',
            'screenshot_url' => $data['screenshot_url'],
            'rewards_screenshot_url' => $data['rewards_screenshot_url'] ?? null,
            'extracted_ocr_text' => $data['extracted_ocr_text'] ?? null,
            'raw_ocr_data' => $data['raw_ocr_data'] ?? null,
            'status' => $data['status'] ?? 'APPROVED',
            'is_ship_record' => $isNewClanRecord,
            'submitted_at' => now(),
        ]);

        return [
            'record' => $record,
            'isNewClanRecord' => $isNewClanRecord,
            'previousRecord' => $previousBest,
        ];
    }

    public function getClassLeaderboard(string $shipClass): array
    {
        $ships = Ship::where('class', $shipClass)->where('is_active', true)->orderBy('name')->get();
        $records = BattleRecord::where('ship_class', $shipClass)
            ->where('status', 'APPROVED')
            ->orderBy('damage', 'desc')
            ->get();

        // Top record per ship
        $topByShip = [];
        foreach ($records as $rec) {
            $key = strtolower($rec->ship_name);
            if (!isset($topByShip[$key])) {
                $topByShip[$key] = $rec;
            }
        }

        $grouped = ['Market' => [], 'Gacha' => [], 'Shop' => [], 'Battle Pass' => []];
        $coveredShips = [];

        foreach ($ships as $ship) {
            $cat = $ship->category ?: 'Market';
            if (!isset($grouped[$cat])) {
                $grouped[$cat] = [];
            }
            $rec = $topByShip[strtolower($ship->name)] ?? null;
            $coveredShips[strtolower($ship->name)] = true;

            $grouped[$cat][] = [
                'ship_name' => $ship->name,
                'tier' => $ship->tier,
                'category' => $cat,
                'record' => $rec ? [
                    'id' => $rec->game_battle_records_id,
                    'discord_user_id' => $rec->discord_users_id,
                    'player_name' => $rec->player_name,
                    'damage' => (int) $rec->damage,
                    'kills' => (int) $rec->kills,
                    'assists' => (int) $rec->assists,
                    'map_name' => $rec->map_name,
                    'screenshot_url' => MediaStorageService::normalizeUrl($rec->screenshot_url),
                    'submitted_at' => $rec->submitted_at,
                ] : null,
            ];
        }

        // Include custom ships with records not in master catalog
        foreach ($topByShip as $key => $rec) {
            if (!isset($coveredShips[$key])) {
                $grouped['Market'][] = [
                    'ship_name' => $rec->ship_name,
                    'tier' => 3,
                    'category' => 'Custom',
                    'record' => [
                        'id' => $rec->game_battle_records_id,
                        'discord_user_id' => $rec->discord_users_id,
                        'player_name' => $rec->player_name,
                        'damage' => (int) $rec->damage,
                        'kills' => (int) $rec->kills,
                        'assists' => (int) $rec->assists,
                        'map_name' => $rec->map_name,
                        'screenshot_url' => MediaStorageService::normalizeUrl($rec->screenshot_url),
                        'submitted_at' => $rec->submitted_at,
                    ],
                ];
            }
        }

        return [
            'class' => $shipClass,
            'meta' => self::SHIP_CLASSES[$shipClass] ?? ['name' => ucfirst($shipClass), 'icon' => '⚓', 'channelName' => $shipClass],
            'grouped' => $grouped,
            'records' => $records->map(fn ($r) => [
                'id' => $r->game_battle_records_id,
                'discord_user_id' => $r->discord_users_id,
                'player_name' => $r->player_name,
                'ship_name' => $r->ship_name,
                'ship_class' => $r->ship_class,
                'damage' => (int) $r->damage,
                'kills' => (int) $r->kills,
                'assists' => (int) $r->assists,
                'map_name' => $r->map_name,
                'screenshot_url' => MediaStorageService::normalizeUrl($r->screenshot_url),
                'is_ship_record' => (bool) $r->is_ship_record,
                'submitted_at' => $r->submitted_at,
            ])->values()->toArray(),
        ];
    }

    public function buildDiscordLeaderboardEmbed(string $shipClass): array
    {
        $board = $this->getClassLeaderboard($shipClass);
        $meta = $board['meta'];
        $fields = [];

        foreach ($board['grouped'] as $cat => $items) {
            if (empty($items)) {
                continue;
            }
            $lines = [];
            foreach (array_slice($items, 0, 15) as $item) {
                if (!empty($item['record'])) {
                    $dmg = number_format($item['record']['damage']);
                    $holder = $item['record']['player_name'];
                    $lines[] = "• **{$item['ship_name']}**: `{$dmg}` — {$holder}";
                } else {
                    $lines[] = "• **{$item['ship_name']}**: *Unclaimed*";
                }
            }
            $fields[] = [
                'name' => "🏷️ _{$cat}_",
                'value' => mb_substr(implode("\n", $lines), 0, 1020) ?: '*None*',
                'inline' => false,
            ];
        }

        if (empty($fields)) {
            $fields[] = ['name' => 'Records', 'value' => '*No ships recorded yet.*', 'inline' => false];
        }

        return [
            'title' => "{$meta['icon']} --- " . strtoupper($meta['name']) . " RECORDS --- {$meta['icon']}",
            'description' => "Official Clan Damage Leaderboard for **{$meta['name']}**.\nSubmit your battle scoreboards via `/record-submit`!",
            'color' => 0x5865F2,
            'fields' => array_slice($fields, 0, 25),
            'footer' => ['text' => 'ARIES Clan Records • Updated ' . now()->format('Y-m-d')],
            'timestamp' => now()->toIso8601String(),
        ];
    }

    public function syncLeaderboardsToDiscord(DiscordRestService $discord): array
    {
        $channels = $discord->getChannels();
        $results = [];

        foreach (self::SHIP_CLASSES as $classKey => $meta) {
            $target = collect($channels)->first(fn ($c) => strtolower($c['name']) === strtolower($meta['channelName']) && $c['type'] === 0);
            if (!$target) {
                $results[$classKey] = ['synced' => false, 'reason' => "Channel #{$meta['channelName']} not found"];
                continue;
            }

            $embed = $this->buildDiscordLeaderboardEmbed($classKey);
            $sent = $discord->sendChannelMessage($target['id'], ['embeds' => [$embed]]);
            $results[$classKey] = ['synced' => (bool) $sent, 'channel' => $target['name']];
        }

        return $results;
    }
}
