<?php

return [

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'discord' => [
        'token' => env('DISCORD_TOKEN'),
        'guild_id' => env('GUILD_ID'),
        'welcome_channel_id' => env('WELCOME_CHANNEL_ID'),
        'ticket_category_id' => env('TICKET_CATEGORY_ID'),
        'closed_category_id' => env('CLOSED_CATEGORY_ID'),
        'verified_role_id' => env('VERIFIED_ROLE_ID'),
    ],

    'ocr' => [
        'gemini_api_key' => env('GEMINI_API_KEY'),
        'ocr_space_key' => env('OCR_API_KEY', 'helloworld'),
    ],

];
