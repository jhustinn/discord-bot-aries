<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use App\Services\BattleRecordService;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class DiscordBotCommand extends Model
{
    use BelongsToDepartemen, HasUuids;

    protected $table = 'discord.discord_bot_commands';
    protected $primaryKey = 'discord_bot_commands_id';
    public $incrementing = false;
    protected $keyType = 'string';

    public const HANDLER_TYPES = [
        'reply_text' => ['label' => 'Balas Teks (Custom Reply)', 'category' => 'Custom', 'desc' => 'Kirim balasan teks dinamis dengan placeholder {user}, {server}, {clan}, {players}, {tickets}'],
        'reply_embed' => ['label' => 'Balas Rich Embed', 'category' => 'Custom', 'desc' => 'Kirim kartu Embed Discord lengkap (judul, deskripsi, warna, footer, gambar)'],
        'clan_stats' => ['label' => 'Live Clan Statistics', 'category' => 'Custom', 'desc' => 'Tampilkan statistik live Clan (Players, Tickets, Battle Records, Active Wars)'],
        'assign_role' => ['label' => 'Auto-Assign Discord Role', 'category' => 'Custom', 'desc' => 'Berikan Role Discord tertentu ke member yang menjalankan command'],
        'send_dm' => ['label' => 'Kirim Direct Message (DM)', 'category' => 'Custom', 'desc' => 'Kirim pesan pribadi (DM) ke member yang menjalankan command'],
        'builtin:verify-panel' => ['label' => 'Built-in: Post Verification Panel', 'category' => 'Built-in', 'desc' => 'Posting panel verifikasi + tombol Open Ticket'],
        'builtin:verify-close' => ['label' => 'Built-in: Close & Archive Ticket', 'category' => 'Built-in', 'desc' => 'Tutup, kunci & arsipkan channel tiket verifikasi'],
        'builtin:verify-stats' => ['label' => 'Built-in: Verification Statistics', 'category' => 'Built-in', 'desc' => 'Tampilkan ringkasan statistik verifikasi'],
        'builtin:rank-check' => ['label' => 'Built-in: Seasonal Rank Check (OCR)', 'category' => 'Built-in', 'desc' => 'Submit screenshot profil untuk ekstraksi OCR rank musiman'],
        'builtin:rank-history' => ['label' => 'Built-in: Rank History', 'category' => 'Built-in', 'desc' => 'Lihat histori rank & progres poin musiman'],
        'builtin:record-submit' => ['label' => 'Built-in: Submit Battle Record (OCR)', 'category' => 'Built-in', 'desc' => 'Submit screenshot scoreboard untuk rekor damage clan'],
        'builtin:record-board' => ['label' => 'Built-in: Ship Class Leaderboard', 'category' => 'Built-in', 'desc' => 'Tampilkan leaderboard rekor damage per kelas kapal'],
        'builtin:rbac' => ['label' => 'Built-in: RBAC Role Manager', 'category' => 'Built-in', 'desc' => 'Kelola role RBAC & sinkronisasi Discord role via slash command'],
    ];

    protected $fillable = [
        'discord_bot_commands_id',
        'global_departemen_id',
        'discord_bot_settings_id',
        'name',
        'description',
        'handler_type',
        'options_schema',
        'response_template',
        'embed_config',
        'action_config',
        'default_member_permissions',
        'is_builtin',
        'is_enabled',
    ];

    protected $casts = [
        'options_schema' => 'array',
        'embed_config' => 'array',
        'action_config' => 'array',
        'is_builtin' => 'boolean',
        'is_enabled' => 'boolean',
    ];

    /**
     * Build the Discord API v10 Slash Command registration payload for this command.
     */
    public function toDiscordPayload(): array
    {
        $payload = [
            'name' => strtolower($this->name),
            'description' => mb_substr($this->description, 0, 100),
        ];

        if ($this->default_member_permissions !== null && $this->default_member_permissions !== '') {
            $payload['default_member_permissions'] = (string) $this->default_member_permissions;
        }

        $options = $this->options_schema;
        if ($this->handler_type === 'builtin:record-board' && empty($options)) {
            $shipChoices = [];
            foreach (BattleRecordService::SHIP_CLASSES as $key => $meta) {
                $shipChoices[] = ['name' => "{$meta['icon']} {$meta['name']}", 'value' => $key];
            }
            $options = [
                ['name' => 'class', 'description' => 'Ship class', 'type' => 3, 'required' => false, 'choices' => $shipChoices],
            ];
        }

        if (is_array($options) && count($options) > 0) {
            $payload['options'] = $options;
        }

        return $payload;
    }

    /**
     * Ensure all 8 built-in commands exist for a departemen (idempotent).
     */
    public static function ensureDefaultsForDepartemen(string $departemenId): void
    {
        $existingCount = self::withoutGlobalScope('departemen')
            ->where('global_departemen_id', $departemenId)
            ->count();

        if ($existingCount > 0) {
            return;
        }

        $shipChoices = [];
        foreach (BattleRecordService::SHIP_CLASSES as $key => $meta) {
            $shipChoices[] = ['name' => "{$meta['icon']} {$meta['name']}", 'value' => $key];
        }

        $defaults = [
            [
                'name' => 'verify-panel',
                'description' => 'Post the verification panel in this channel',
                'handler_type' => 'builtin:verify-panel',
                'default_member_permissions' => '8',
                'options_schema' => null,
            ],
            [
                'name' => 'verify-close',
                'description' => 'Close, archive, and lock the current verification ticket',
                'handler_type' => 'builtin:verify-close',
                'default_member_permissions' => '16',
                'options_schema' => null,
            ],
            [
                'name' => 'verify-stats',
                'description' => 'View verification statistics',
                'handler_type' => 'builtin:verify-stats',
                'default_member_permissions' => '8',
                'options_schema' => null,
            ],
            [
                'name' => 'rank-check',
                'description' => 'Submit your profile screenshot for a season rank check',
                'handler_type' => 'builtin:rank-check',
                'default_member_permissions' => null,
                'options_schema' => [
                    ['name' => 'season', 'description' => 'Season number (e.g. 14)', 'type' => 4, 'required' => true, 'min_value' => 1, 'max_value' => 100],
                    ['name' => 'screenshot', 'description' => 'Modern Warships profile / statistics screenshot', 'type' => 11, 'required' => true],
                ],
            ],
            [
                'name' => 'rank-history',
                'description' => 'View rank history and seasonal points progression',
                'handler_type' => 'builtin:rank-history',
                'default_member_permissions' => null,
                'options_schema' => [
                    ['name' => 'user', 'description' => 'Member to view rank history for (default: yourself)', 'type' => 6, 'required' => false],
                ],
            ],
            [
                'name' => 'record-submit',
                'description' => 'Submit an end-of-battle scoreboard screenshot for clan damage records',
                'handler_type' => 'builtin:record-submit',
                'default_member_permissions' => null,
                'options_schema' => [
                    ['name' => 'screenshot', 'description' => 'Scoreboard results screenshot showing damage and ship', 'type' => 11, 'required' => true],
                    ['name' => 'rewards_screenshot', 'description' => 'Optional: Rewards screenshot', 'type' => 11, 'required' => false],
                    ['name' => 'ship', 'description' => 'Optional: Ship name override', 'type' => 3, 'required' => false],
                    ['name' => 'damage', 'description' => 'Optional: Damage amount override', 'type' => 4, 'required' => false],
                ],
            ],
            [
                'name' => 'record-board',
                'description' => 'Display the Clan Damage Leaderboard for a ship class',
                'handler_type' => 'builtin:record-board',
                'default_member_permissions' => null,
                'options_schema' => [
                    ['name' => 'class', 'description' => 'Ship class', 'type' => 3, 'required' => false, 'choices' => $shipChoices],
                ],
            ],
            [
                'name' => 'rbac',
                'description' => 'Manage Clan & Server RBAC Roles, Permissions, and Discord Role sync',
                'handler_type' => 'builtin:rbac',
                'default_member_permissions' => null,
                'options_schema' => [
                    ['name' => 'list', 'description' => 'List all RBAC roles', 'type' => 1],
                    ['name' => 'user', 'description' => 'View user RBAC roles & permissions', 'type' => 1, 'options' => [['name' => 'target', 'description' => 'Target user', 'type' => 6, 'required' => false]]],
                    ['name' => 'assign', 'description' => 'Assign an RBAC role to a member', 'type' => 1, 'options' => [['name' => 'target', 'description' => 'Target member', 'type' => 6, 'required' => true], ['name' => 'role', 'description' => 'Role slug or name', 'type' => 3, 'required' => true]]],
                    ['name' => 'revoke', 'description' => 'Revoke an RBAC role from a member', 'type' => 1, 'options' => [['name' => 'target', 'description' => 'Target member', 'type' => 6, 'required' => true], ['name' => 'role', 'description' => 'Role slug or name', 'type' => 3, 'required' => true]]],
                    ['name' => 'link-discord', 'description' => 'Link an RBAC role to a Discord role', 'type' => 1, 'options' => [['name' => 'role', 'description' => 'RBAC role slug or name', 'type' => 3, 'required' => true], ['name' => 'discord_role', 'description' => 'Discord server role', 'type' => 8, 'required' => true]]],
                ],
            ],
        ];

        foreach ($defaults as $item) {
            self::withoutGlobalScope('departemen')->firstOrCreate(
                ['global_departemen_id' => $departemenId, 'name' => $item['name']],
                [
                    'description' => $item['description'],
                    'handler_type' => $item['handler_type'],
                    'options_schema' => $item['options_schema'],
                    'default_member_permissions' => $item['default_member_permissions'],
                    'is_builtin' => true,
                    'is_enabled' => true,
                ]
            );
        }
    }
}
