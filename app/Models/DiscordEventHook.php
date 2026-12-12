<?php

namespace App\Models;

use App\Models\Concerns\BelongsToDepartemen;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;

class DiscordEventHook extends Model
{
    use HasUuids, BelongsToDepartemen;

    public const EVENT_CATALOG = [
        'member_join' => [
            'icon' => '👋',
            'label_id' => 'Member Bergabung (Welcome)',
            'label_en' => 'Member Joined Server (Welcome)',
            'desc_id' => 'Terpicu otomatis saat anggota baru masuk ke server Discord.',
            'desc_en' => 'Triggered automatically whenever a new member joins the Discord server.',
        ],
        'member_leave' => [
            'icon' => '🚪',
            'label_id' => 'Member Keluar (Farewell)',
            'label_en' => 'Member Left Server (Farewell)',
            'desc_id' => 'Terpicu saat anggota keluar atau di-kick dari server Discord.',
            'desc_en' => 'Triggered when a member leaves or is kicked from the Discord server.',
        ],
        'message_keyword' => [
            'icon' => '💬',
            'label_id' => 'Auto-Reply Kata Kunci Pesan',
            'label_en' => 'Keyword Auto-Reply Message',
            'desc_id' => 'Terpicu saat pesan di channel mengandung kata kunci tertentu.',
            'desc_en' => 'Triggered when a message matches configured keywords in a channel.',
        ],
        'message_delete' => [
            'icon' => '🗑️',
            'label_id' => 'Pesan Dihapus (Audit Log)',
            'label_en' => 'Message Deleted (Audit Log)',
            'desc_id' => 'Catat log saat pesan dihapus dari channel Discord.',
            'desc_en' => 'Record audit event when a message is deleted in Discord.',
        ],
        'member_boost' => [
            'icon' => '🚀',
            'label_id' => 'Server Boost Baru',
            'label_en' => 'New Server Boost',
            'desc_id' => 'Terpicu saat member mulai melakukan Nitro Boost pada server.',
            'desc_en' => 'Triggered when a member boosts the Discord server.',
        ],
        'ticket_created' => [
            'icon' => '🎫',
            'label_id' => 'Tiket Verifikasi Dibuka',
            'label_en' => 'Verification Ticket Opened',
            'desc_id' => 'Terpicu saat member membuka tiket verifikasi clan baru.',
            'desc_en' => 'Triggered when a member opens a new verification ticket.',
        ],
        'ticket_approved' => [
            'icon' => '✅',
            'label_id' => 'Tiket Verifikasi Disetujui',
            'label_en' => 'Verification Ticket Approved',
            'desc_id' => 'Terpicu saat admin menyetujui tiket verifikasi member.',
            'desc_en' => 'Triggered when an admin approves a member verification ticket.',
        ],
        'ticket_rejected' => [
            'icon' => '❌',
            'label_id' => 'Tiket Verifikasi Ditolak',
            'label_en' => 'Verification Ticket Rejected',
            'desc_id' => 'Terpicu saat admin menolak tiket verifikasi member.',
            'desc_en' => 'Triggered when an admin rejects a verification ticket.',
        ],
        'battle_record_created' => [
            'icon' => '🏆',
            'label_id' => 'Rekor Pertempuran Baru',
            'label_en' => 'New Battle Record Submitted',
            'desc_id' => 'Terpicu saat skor / battle record baru tersimpan oleh bot.',
            'desc_en' => 'Triggered when a new battle record is saved by the bot.',
        ],
        'message_reaction_add' => [
            'icon' => '❤️',
            'label_id' => 'Member Klik Emoji (Reaction)',
            'label_en' => 'Member Added Reaction (Emoji)',
            'desc_id' => 'Terpicu saat member klik emoji tertentu pada pesan (cocok untuk Reaction Role!).',
            'desc_en' => 'Triggered when a member reacts with an emoji on a message (great for Reaction Roles!).',
        ],
        'voice_join' => [
            'icon' => '🎙️',
            'label_id' => 'Member Masuk Voice Channel',
            'label_en' => 'Member Joined Voice Channel',
            'desc_id' => 'Terpicu saat member masuk ke voice channel tertentu di Discord.',
            'desc_en' => 'Triggered when a member joins a Discord voice channel.',
        ],
        'voice_leave' => [
            'icon' => '🔇',
            'label_id' => 'Member Keluar Voice Channel',
            'label_en' => 'Member Left Voice Channel',
            'desc_id' => 'Terpicu saat member keluar dari voice channel Discord.',
            'desc_en' => 'Triggered when a member leaves a Discord voice channel.',
        ],
        'member_role_add' => [
            'icon' => '🎖️',
            'label_id' => 'Role Member Ditambahkan',
            'label_en' => 'Member Role Added',
            'desc_id' => 'Terpicu saat member menerima role Discord tertentu.',
            'desc_en' => 'Triggered when a Discord role is assigned to a member.',
        ],
        'member_role_remove' => [
            'icon' => '📤',
            'label_id' => 'Role Member Dicabut',
            'label_en' => 'Member Role Removed',
            'desc_id' => 'Terpicu saat role Discord dicabut dari member.',
            'desc_en' => 'Triggered when a Discord role is removed from a member.',
        ],
        'message_attachment' => [
            'icon' => '📎',
            'label_id' => 'Pesan dengan Lampiran / Gambar',
            'label_en' => 'Message with Attachment / Image',
            'desc_id' => 'Terpicu saat member mengirim gambar atau file di channel tertentu.',
            'desc_en' => 'Triggered when a member posts an image or file attachment in a channel.',
        ],
    ];

    public const ACTION_CATALOG = [
        'send_embed' => [
            'icon' => '🎨',
            'label_id' => 'Kirim Rich Embed ke Channel',
            'label_en' => 'Send Rich Embed to Channel',
            'desc_id' => 'Kirim kartu embed Discord berwarna lengkap dengan avatar/gambar & footer.',
            'desc_en' => 'Send a styled Discord embed card with avatar/image & footer.',
        ],
        'send_message' => [
            'icon' => '✉️',
            'label_id' => 'Kirim Pesan Teks ke Channel',
            'label_en' => 'Send Text Message to Channel',
            'desc_id' => 'Kirim pesan teks biasa (mendukung markdown & mention {user}).',
            'desc_en' => 'Send a plain text message (supports markdown & {user} mention).',
        ],
        'send_dm' => [
            'icon' => '📩',
            'label_id' => 'Kirim DM Pribadi ke Member',
            'label_en' => 'Send Direct Message (DM) to Member',
            'desc_id' => 'Kirim pesan sambutan / notifikasi langsung ke DM member.',
            'desc_en' => 'Send a private welcome or notification message directly to the member.',
        ],
        'assign_role' => [
            'icon' => '🏷️',
            'label_id' => 'Otomatis Berikan Role Discord (Auto-Role)',
            'label_en' => 'Auto-Assign Discord Role',
            'desc_id' => 'Otomatis memasangkan role Discord ke member saat event terjadi.',
            'desc_en' => 'Automatically grant a Discord role to the member when triggered.',
        ],
        'http_webhook' => [
            'icon' => '🔗',
            'label_id' => 'Kirim Outgoing HTTP Webhook (JSON + HMAC)',
            'label_en' => 'Send Outgoing HTTP Webhook (JSON + HMAC)',
            'desc_id' => 'Kirim HTTP POST JSON ke n8n, Zapier, Make, Slack, atau server eksternal Anda.',
            'desc_en' => 'Send an HTTP POST JSON payload to n8n, Zapier, Make, Slack, or your own API.',
        ],
    ];

    protected $table = 'discord.discord_event_hooks';
    protected $primaryKey = 'discord_event_hooks_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'discord_event_hooks_id',
        'global_departemen_id',
        'discord_guilds_id',
        'name',
        'event_type',
        'action_type',
        'channel_id',
        'role_id',
        'webhook_url',
        'webhook_secret_encrypted',
        'filter_config',
        'message_template',
        'embed_config',
        'is_enabled',
        'trigger_count',
        'last_triggered_at',
        'last_error',
    ];

    protected $casts = [
        'filter_config' => 'array',
        'embed_config' => 'array',
        'is_enabled' => 'boolean',
        'trigger_count' => 'integer',
        'last_triggered_at' => 'datetime',
    ];

    public function logs()
    {
        return $this->hasMany(
            DiscordEventHookLog::class,
            'discord_event_hooks_id',
            'discord_event_hooks_id'
        )->orderByDesc('created_at');
    }

    public function getWebhookSecret(): ?string
    {
        if (!$this->webhook_secret_encrypted) {
            return null;
        }
        try {
            return Crypt::decryptString($this->webhook_secret_encrypted);
        } catch (\Throwable) {
            return null;
        }
    }

    public function setWebhookSecret(?string $plain): void
    {
        $this->webhook_secret_encrypted = $plain ? Crypt::encryptString($plain) : null;
    }

    public function maskedWebhookSecret(): ?string
    {
        $plain = $this->getWebhookSecret();
        if (!$plain) {
            return null;
        }
        $len = strlen($plain);
        return $len <= 8 ? str_repeat('•', $len) : substr($plain, 0, 4) . '••••' . substr($plain, -4);
    }
}
