<?php

namespace App\Http\Controllers\Webhook;

use App\Http\Controllers\Controller;
use App\Models\DiscordCustomEvent;
use App\Services\Discord\DiscordHookDispatcher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomEventWebhookController extends Controller
{
    public function trigger(Request $request, string $token, DiscordHookDispatcher $dispatcher): JsonResponse
    {
        $event = DiscordCustomEvent::withoutGlobalScope('departemen')
            ->where('webhook_token', $token)
            ->first();

        if (!$event) {
            return response()->json([
                'ok' => false,
                'error' => 'Custom event token not found.',
            ], 404);
        }

        if (!$event->is_enabled) {
            return response()->json([
                'ok' => false,
                'error' => 'This custom event is currently paused.',
            ], 423);
        }

        $incoming = $request->all();
        $defaults = is_array($event->default_payload) ? $event->default_payload : [];

        $context = array_merge([
            'event_name' => $event->name,
            'event_key' => $event->event_key,
            'trigger_source' => 'incoming_webhook',
            'username' => 'WebhookTrigger',
            'display_name' => $incoming['display_name'] ?? $incoming['user'] ?? $defaults['display_name'] ?? 'External Trigger',
            'message' => $incoming['message'] ?? $defaults['message'] ?? "Custom event '{$event->name}' triggered via webhook.",
        ], $defaults, $incoming);

        $guildId = !empty($context['guild_id']) ? (string) $context['guild_id'] : null;

        $results = $dispatcher->dispatch(
            $event->fullEventType(),
            $context,
            $event->global_departemen_id,
            $guildId
        );

        $event->increment('trigger_count');
        $event->forceFill(['last_triggered_at' => now()])->save();

        return response()->json([
            'ok' => true,
            'event' => $event->fullEventType(),
            'hooks_triggered' => count($results),
            'results' => $results,
        ]);
    }
}
