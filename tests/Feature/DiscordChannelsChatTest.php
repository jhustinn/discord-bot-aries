<?php

namespace Tests\Feature;

use App\Models\BotSetting;
use App\Models\GlobalDepartemen;
use App\Models\User;
use App\Services\Discord\DiscordRestService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class DiscordChannelsChatTest extends TestCase
{
    use RefreshDatabase;

    private function seedBotAndAdmin(): array
    {
        $dep = GlobalDepartemen::where('is_default', true)->firstOrFail();

        $bot = BotSetting::withoutGlobalScope('departemen')->create([
            'global_departemen_id' => $dep->global_departemen_id,
            'label' => 'Test Bot',
            'discord_application_id' => '999000111222333444',
            'discord_token' => 'MTUyODk0OTYzNjc0NjcwNjk0NQ.test.discord_token_value',
            'guild_id' => '770004215678369883',
            'is_active' => true,
            'is_primary' => true,
        ]);

        $admin = User::create([
            'global_departemen_id' => $dep->global_departemen_id,
            'role' => User::ROLE_SUPERADMIN,
            'name' => 'Discord Chat Admin',
            'email' => 'chat-admin@aries.test',
            'password' => 'secret123',
            'is_active' => true,
        ]);

        return [$dep, $bot, $admin];
    }

    public function test_rich_message_hydration_emojis_and_pins(): void
    {
        [, , $admin] = $this->seedBotAndAdmin();

        Http::fake([
            'https://discord.com/api/v10/users/@me' => Http::response([
                'id' => '999000111222333444',
                'username' => 'aries_bot',
                'global_name' => 'ARIES Bot',
            ], 200),
            'https://discord.com/api/v10/guilds/770004215678369883/emojis' => Http::response([
                ['id' => '888777666', 'name' => 'aries_fire', 'animated' => true, 'available' => true],
            ], 200),
            'https://discord.com/api/v10/channels/1565355011272089731/messages*' => Http::response([
                [
                    'id' => '5002',
                    'channel_id' => '1565355011272089731',
                    'type' => 19,
                    'content' => 'Halo <@111222> cek <#1565355011272089731> <:aries_fire:888777666>',
                    'author' => ['id' => '999000111222333444', 'username' => 'aries_bot', 'global_name' => 'ARIES Bot', 'bot' => true],
                    'timestamp' => '2026-12-13T05:00:00+00:00',
                    'edited_timestamp' => '2026-12-13T05:01:00+00:00',
                    'pinned' => true,
                    'mentions' => [['id' => '111222', 'username' => 'pilot1', 'global_name' => 'Pilot One']],
                    'mention_roles' => ['333444'],
                    'mention_everyone' => false,
                    'referenced_message' => [
                        'id' => '5001',
                        'content' => 'Pesan sebelumnya',
                        'author' => ['id' => '111222', 'username' => 'pilot1', 'global_name' => 'Pilot One', 'bot' => false],
                        'attachments' => [],
                    ],
                    'reactions' => [
                        ['emoji' => ['id' => null, 'name' => '🔥', 'animated' => false], 'count' => 3, 'me' => true],
                        ['emoji' => ['id' => '888777666', 'name' => 'aries_fire', 'animated' => true], 'count' => 2, 'me' => false],
                    ],
                    'attachments' => [],
                    'embeds' => [
                        [
                            'title' => 'Embed Card',
                            'description' => 'Details',
                            'color' => 5793266,
                            'fields' => [['name' => 'F1', 'value' => 'V1', 'inline' => true]],
                            'footer' => ['text' => 'ARIES Footer'],
                        ],
                    ],
                ],
            ], 200),
            'https://discord.com/api/v10/channels/1565355011272089731/pins' => Http::response([
                [
                    'id' => '5002',
                    'channel_id' => '1565355011272089731',
                    'type' => 19,
                    'content' => 'Pinned sample',
                    'author' => ['id' => '999000111222333444', 'username' => 'aries_bot', 'bot' => true],
                    'timestamp' => '2026-12-13T05:00:00+00:00',
                    'pinned' => true,
                ],
            ], 200),
        ]);

        $discord = app(DiscordRestService::class);

        $messages = $discord->getChannelMessages('1565355011272089731', 50, true, '9999');
        $this->assertCount(1, $messages);
        $msg = $messages[0];
        $this->assertSame('5002', $msg['id']);
        $this->assertTrue($msg['pinned']);
        $this->assertSame('2026-12-13T05:01:00+00:00', $msg['editedTimestamp']);
        $this->assertSame('5001', $msg['referencedMessage']['id']);
        $this->assertSame('Pilot One', $msg['referencedMessage']['author']['displayName']);
        $this->assertCount(2, $msg['reactions']);
        $this->assertTrue($msg['reactions'][0]['me']);
        $this->assertSame('Embed Card', $msg['embeds'][0]['title']);
        $this->assertSame('ARIES Footer', $msg['embeds'][0]['footer']['text']);

        $emojis = $discord->getGuildEmojis('770004215678369883', true);
        $this->assertCount(1, $emojis);
        $this->assertTrue($emojis[0]['animated']);
        $this->assertStringContainsString('888777666.gif', $emojis[0]['url']);

        $pins = $discord->getPinnedMessages('1565355011272089731', true);
        $this->assertCount(1, $pins);
        $this->assertSame('Pinned sample', $pins[0]['content']);

        // Confirm authenticated page access still renders Channels/Index cleanly
        $this->actingAs($admin)->get('/channels?channel=1565355011272089731&guild=770004215678369883')->assertOk();
    }

    public function test_send_reply_with_multipart_file_edit_reactions_and_pins(): void
    {
        [, , $admin] = $this->seedBotAndAdmin();

        Http::fake([
            'https://discord.com/api/v10/channels/1565355011272089731/messages' => Http::response(['id' => '7001'], 200),
            'https://discord.com/api/v10/channels/1565355011272089731/messages/7001' => Http::response(['id' => '7001', 'content' => 'Edited text'], 200),
            'https://discord.com/api/v10/channels/1565355011272089731/messages/7001/reactions/*' => Http::response(null, 204),
            'https://discord.com/api/v10/channels/1565355011272089731/pins/7001' => Http::response(null, 204),
        ]);

        // 1. Send reply with ping toggle + uploaded file
        $file = UploadedFile::fake()->create('screenshot.png', 12, 'image/png');
        $this->actingAs($admin)
            ->post('/channels/1565355011272089731/messages', [
                'content' => 'Reply with attachment <@111222>',
                'reply_to_message_id' => '5001',
                'reply_ping' => false,
                'files' => [$file],
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        Http::assertSent(function ($req) {
            return $req->url() === 'https://discord.com/api/v10/channels/1565355011272089731/messages'
                && $req->method() === 'POST'
                && $req->isMultipart()
                && str_contains($req->body(), '5001')
                && str_contains($req->body(), 'screenshot.png');
        });

        // 2. Edit bot message
        $this->actingAs($admin)
            ->patch('/channels/1565355011272089731/messages/7001', [
                'content' => 'Edited text',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        Http::assertSent(function ($req) {
            return $req->url() === 'https://discord.com/api/v10/channels/1565355011272089731/messages/7001'
                && $req->method() === 'PATCH'
                && ($req->data()['content'] ?? '') === 'Edited text';
        });

        // 3. Add Unicode reaction & remove Custom Emoji reaction
        $this->actingAs($admin)
            ->post('/channels/1565355011272089731/messages/7001/reactions', [
                'emoji' => '🔥',
                'action' => 'add',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->actingAs($admin)
            ->post('/channels/1565355011272089731/messages/7001/reactions', [
                'emoji' => 'aries_fire:888777666',
                'action' => 'remove',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        Http::assertSent(fn ($req) => $req->method() === 'DELETE'
            && str_contains($req->url(), '/reactions/aries_fire:888777666/@me'));

        // 4. Pin & Unpin message
        $this->actingAs($admin)
            ->post('/channels/1565355011272089731/messages/7001/pin')
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->actingAs($admin)
            ->delete('/channels/1565355011272089731/messages/7001/pin')
            ->assertRedirect()
            ->assertSessionHas('success');
    }
}
