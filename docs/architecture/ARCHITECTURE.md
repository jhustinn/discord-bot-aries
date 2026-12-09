# ðŸ›ï¸ System Architecture â€” Full Laravel 13 + Inertia React Monolith

The ARIES Modern Warships platform is built as a **single-project Modern Monolith**: **Laravel 13.46.0** + **Inertia.js (React 19 + TypeScript + Tailwind CSS v4)** + **Native DiscordPHP Bot Daemon**.

---

## ðŸ“ Monolith Architecture Overview

```mermaid
flowchart TD
    subgraph Discord["Discord Server & Gateway"]
        User["Discord Member"]
        Gateway["Discord Gateway v10 (WSS)"]
        DiscordAPI["Discord REST API v10 (HTTPS)"]
    end

    subgraph LaravelMonolith["Full Laravel 13 Monolith (Repository Root)"]
        BotDaemon["Native Bot Daemon (php artisan discord:run)"]
        DiscordRest["DiscordRestService (Direct API v10)"]
        OCR["OcrService (Gemini Vision + OCR.space)"]
        Transcript["TranscriptService & BattleRecordService"]
        WebCtrls["Inertia Web Controllers (routes/web.php)"]
        Middleware["HandleInertiaRequests (Session Auth, Flash, Notifications)"]
        Eloquent["Eloquent ORM (20 Models)"]
        DB[("PostgreSQL / MySQL / SQLite")]
    end

    subgraph Browser["Browser (Inertia.js React 19)"]
        Pages["16 React Pages (resources/js/Pages/)"]
        CustomSelect["Zero-Dep CustomSelect Multi-Role"]
    end

    User <-->|Slash Commands, Buttons, Screenshots| Gateway
    Gateway <--> BotDaemon
    BotDaemon --> OCR
    BotDaemon --> Eloquent
    BotDaemon --> DiscordRest

    Browser <-->|Inertia Page Visits & Forms (Session + CSRF)| Middleware
    Middleware --> WebCtrls
    WebCtrls --> Eloquent
    WebCtrls --> DiscordRest
    WebCtrls --> Transcript
    DiscordRest <-->|Bot Token over Verified TLS| DiscordAPI
    Eloquent <--> DB
```

---

## âš¡ Why Inertia.js (Zero REST API)?

1. **Server-Loaded Page Content**: Every route in [`routes/web.php`](../../routes/web.php) resolves through a Laravel Web Controller that queries PostgreSQL/Discord and returns `Inertia::render('Page/Name', [...])`. The initial HTML response already embeds the page payload (`<script data-page="app">`), eliminating empty client-side loading states and `useEffect(fetch(...))` waterfalls.
2. **SPA Speed Without API Boilerplate**: Navigating via Inertia `<Link>` or submitting forms via `useForm` / `router.post` swaps only the page content JSON without full browser reloads.
3. **Native Laravel Security**: Uses Laravel's built-in **HTTP-only Session Cookies + CSRF tokens** instead of JWTs in `localStorage` or cross-origin CORS configurations.
4. **Shared Real-Time Context**: [`HandleInertiaRequests.php`](../../app/Http/Middleware/HandleInertiaRequests.php) automatically shares `auth.user`, `notifications`, and `flash` toasts on every response.

---

## ðŸ”„ Verification & Auto-OCR Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Member as Discord User
    participant Bot as RunDiscordBot (Laravel)
    participant OCR as OcrService (Gemini/OCR.space)
    participant DB as PostgreSQL (Eloquent)
    actor Admin as Admin (Inertia Dashboard)

    Member->>Bot: Clicks 'Open Ticket' button
    Bot->>Member: Creates private channel open-ticket-XX
    Member->>Bot: Uploads profile screenshot + IGN
    Bot->>OCR: extractProfile(imageBinary)
    OCR-->>Bot: { playerName, playerId, playerLevel, rank }
    Bot->>DB: Creates VerificationTicket + DiscordUser + Notification
    Bot->>Member: Replies with Verification Submitted embed
    Admin->>DB: Reviews & clicks Approve on /tickets (Inertia PATCH)
    Admin->>Member: DiscordRestService grants VERIFIED_ROLE_ID
```

---

## ðŸ”’ Secure Cross-Platform TLS (`AppServiceProvider`)

[`app/Providers/AppServiceProvider.php`](../../app/Providers/AppServiceProvider.php) configures `Http::globalOptions(['verify' => ...])` automatically using `CURL_CA_BUNDLE` / `SSL_CERT_FILE` when present in the environment, falling back to `composer/ca-bundle` â€” guaranteeing verified HTTPS requests to Discord API v10 and Google Gemini across Windows, Linux, and macOS.
