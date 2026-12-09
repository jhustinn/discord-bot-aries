# ðŸ“‹ System Prerequisites

Before setting up the **ARIES Full Laravel 13 + Inertia React Monolith**, ensure your environment meets the following requirements.

---

## ðŸ’» Operating System Support
- **Windows**: Windows 10/11 or Windows Server (PowerShell 5.1+ or 7+).
- **Linux**: Ubuntu 20.04/22.04/24.04, Debian 11/12, or RHEL/CentOS 8+.
- **macOS**: macOS Monterey (12.0) or newer.

---

## ðŸ“¦ Required Software Runtimes

| Tool / Runtime | Minimum Version | Tested Version | Purpose |
| :--- | :--- | :--- | :--- |
| **PHP** | `8.3.0` | `8.4.25` | Laravel 13.46.0 Web Server, Inertia Backend & Native DiscordPHP Bot |
| **Composer** | `2.5.0` | `2.6.6+` | PHP package manager (`laravel/framework`, `inertiajs/inertia-laravel`, `team-reflex/discord-php`) |
| **Node.js** | `v18.0.0` | `v20.x` / `v22.x LTS` | **Build-time only** for compiling React + Tailwind v4 assets via Vite |
| **npm** | `v9.0.0` | `v10.x` | Frontend asset package manager |
| **PostgreSQL** | `14+` | `17.x` | Primary database (MySQL 8+ and SQLite also supported) |

> [!NOTE]
> Node.js is **no longer required to run the Discord Bot or backend services** at runtime. It is only used to compile `resources/js/` assets via `npm run build` (or `npm run dev` during frontend development).

---

## ðŸ˜ Required PHP Extensions

Ensure these extensions are enabled in your `php.ini`:

```ini
extension=bcmath         ; Required for Discord 64-bit Snowflake IDs
extension=curl           ; Required for Discord REST API v10 & Gemini Vision HTTP calls
extension=fileinfo       ; Required for image MIME validation
extension=gd             ; Image processing support
extension=intl           ; Unicode string formatting
extension=mbstring       ; Multi-byte Unicode IGN preservation (Î¨, Î©, Î£, etc.)
extension=openssl        ; Required for Discord Gateway WSS & HTTPS TLS
extension=pdo_pgsql      ; PostgreSQL driver (default)
extension=pgsql          ; PostgreSQL native extension
; Optional if using MySQL or SQLite:
; extension=pdo_mysql
; extension=pdo_sqlite
```

Verify with:
```bash
php -v
php -m
```

---

## ðŸ”‘ External Accounts & API Keys

1. **Discord Application & Bot Token**: Created in the [Discord Developer Portal](https://discord.com/developers/applications) with **Server Members Intent** and **Message Content Intent** enabled.
2. **Google Gemini API Key (Recommended for OCR)**: Free key from [Google AI Studio](https://aistudio.google.com/) for Gemini 1.5 Flash Vision.
3. **OCR.space API Key (Optional fallback)**: Defaults to `helloworld`.
