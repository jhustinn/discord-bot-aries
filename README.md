<div align="center">

# ⚡ ARIES Modern Warships — Full Laravel 13 + Inertia React Monolith

### Automated Discord Verification, Native DiscordPHP Bot, Gemini Vision OCR, Unified 1:1 Discord–Web RBAC & 6-Schema PostgreSQL Architecture

[![Laravel](https://img.shields.io/badge/Laravel-13.46.0-FF2D20?style=for-the-badge&logo=laravel&logoColor=white)](https://laravel.com/)
[![Inertia.js](https://img.shields.io/badge/Inertia.js-React_19-9553E9?style=for-the-badge&logo=inertia&logoColor=white)](https://inertiajs.com/)
[![PHP](https://img.shields.io/badge/PHP-8.4-777BB4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17_Multi--Schema-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![DiscordPHP](https://img.shields.io/badge/DiscordPHP-v10.78-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://github.com/discord-php/DiscordPHP)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

[📖 Documentation Hub](docs/README.md) · [🛠️ Installation](docs/setup/INSTALLATION.md) · [🚀 Running Guide](docs/running/RUNNING_GUIDE.md) · [💾 Database Guide](docs/database/DATABASE_GUIDE.md) · [📑 Schema Reference](docs/database/SCHEMA_REFERENCE.md)

</div>

---

## 🌟 Architecture Highlights (100% Full Laravel — Zero REST API)

This project is a **single-project Full Laravel 13 Modern Monolith**:
- **Frontend inside Laravel (`resources/js/`)**: React 19 + TypeScript + Tailwind CSS v4 powered by **Inertia.js**. Pages receive data directly from Laravel controllers on initial server load — no client-side REST API (`/api/*`), no `localStorage` tokens, and no CORS issues.
- **Native Discord Bot (`php artisan discord:run`)**: Runs 100% inside Laravel via `team-reflex/discord-php`, accessing Eloquent models directly in memory and controllable live from `/bot-monitor` (Connect, Disconnect, Restart, Test Token, Sync Slash Commands, encrypted DB credentials).
- **6-Schema PostgreSQL Database (`system`, `auth`, `discord`, `verification`, `game`, `clan`)**: Cleanly separated by domain following strict `{schema}.{schema}_{entity}` table naming and `{table}_id` primary/foreign keys, with zero-data-loss migrations.
- **Direct Discord REST Integration (`App\Services\Discord\DiscordRestService`)**: Admin actions (sync roles, assign/revoke roles, member moderation, channel chat, embed builder, ticket archiving) talk straight to Discord API v10 using encrypted `discord.discord_bot_settings` or `.env`.
- **Built-in Dual OCR (`App\Services\OcrService`)**: Google Gemini 1.5 Flash Vision primary with OCR.space Engine 2 fallback for Modern Warships profiles (Unicode-preserving) and battle scoreboards.

---

## 📁 Project Structure

```
discord-bot-aries/
├── app/
│   ├── Console/Commands/RunDiscordBot.php     # Native Discord Bot daemon (slash commands, tickets, OCR, guild sync)
│   ├── Http/
│   │   ├── Controllers/Web/                   # Pure Inertia Web Controllers (Auth, Dashboard, BotMonitor, Tickets, Roles, Discord, Clan)
│   │   └── Middleware/HandleInertiaRequests.php
│   ├── Models/                                # 22 Eloquent ORM models across 6 PostgreSQL schemas
│   └── Services/
│       ├── Discord/                           # DiscordRestService, BotConfigService, BotProcessManager
│       ├── OcrService.php                     # Gemini Vision + OCR.space profile & scoreboard OCR
│       ├── TranscriptService.php              # Ticket transcript archiving (verification_ticket_transcripts) & .TXT export
│       ├── BattleRecordService.php            # Ship class leaderboards & Discord channel sync
│       └── MediaStorageService.php            # Local uploads/ media persistence
├── resources/
│   ├── css/app.css                            # Tailwind CSS v4 theme
│   ├── views/app.blade.php                    # Inertia root blade template
│   └── js/
│       ├── app.tsx                            # Inertia React entrypoint
│       ├── layout/                            # AppLayout, AppSidebar, AppHeader
│       ├── components/ui/select/              # Zero-dependency CustomSelect multi-role component
│       └── Pages/                             # 16 Inertia React Pages (Dashboard, Tickets, Roles, Channels, Members, Ships, Records, Players, Teams, Wars, Seasons, BotMonitor, Transcript, Settings, Users, Auth)
├── routes/web.php                             # Pure Inertia Web Routes (Session + CSRF Auth)
├── database/
│   ├── migrations/                            # Multi-schema PostgreSQL migrations (6 domain schemas + public)
│   └── seeders/                               # ShipSeeder, RestoreBackupSeeder, DatabaseSeeder
├── uploads/                                   # Permanent verification & scoreboard screenshots
└── docs/                                      # Complete Documentation Hub
```

---

## 💾 Multi-Schema & Multi-Client Database Overview

| Schema | Tables (`{schema}_{entity}`) | Scoping & Primary Key |
| :--- | :--- | :--- |
| `global` | `global_departemen` *(Clients: ARIES, ...)* | `global_departemen_id` (Tenant Root) |
| `system` | `system_notifications`, `system_audit_logs` | `{table}_id` + `global_departemen_id` |
| `auth` | `auth_users`, `auth_password_reset_tokens`, `auth_roles`, `auth_permissions`, `auth_role_permissions`, `auth_user_roles` | `{table}_id` + `global_departemen_id` |
| `discord` | `discord_bot_settings`, `discord_guilds`, `discord_users` | `{table}_id` + `global_departemen_id` |
| `verification` | `verification_tickets`, `verification_ticket_transcripts`, `verification_players` | `{table}_id` + `global_departemen_id` |
| `game` | `game_ships`, `game_battle_records`, `game_rank_histories` | `{table}_id` + `global_departemen_id` |
| `clan` | `clan_seasons`, `clan_teams`, `clan_team_members`, `clan_wars`, `clan_war_rosters`, `clan_ranks`, `clan_points`, `clan_points_history`, `clan_player_availabilities` | `{table}_id` + `global_departemen_id` |
| `public` | `migrations`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs` | Laravel Core |

See [Database Schema Reference](docs/database/SCHEMA_REFERENCE.md) for the full ERD and column mapping.

---

## ⚡ Quick Start

```bash
# 1. Clone repository
git clone https://github.com/jhustinn/discord-bot-aries.git
cd discord-bot-aries

# 2. Install PHP & Frontend dependencies
composer install
npm install

# 3. Configure environment (PostgreSQL recommended)
cp .env.example .env
php artisan key:generate
# Fill DB_* (or configure Discord token directly in /bot-monitor UI)

# 4. Run database migrations & seeders
php artisan migrate --seed

# 5. Build Inertia React assets
npm run build
```

---

## 🏃 Running the Application

* **Terminal 1 — Web Admin Panel (Laravel 13 + Inertia)**:
  ```bash
  php artisan serve --port=8000
  ```
  Open [http://localhost:8000](http://localhost:8000) (Default admin: `admin@aries.com` / `admin123`).

* **Terminal 2 — Native Discord Bot Daemon**:
  ```bash
  php artisan discord:run
  ```
  *(You can also connect, disconnect, restart, and configure the bot token live from `/bot-monitor`!)*

* **Run Automated Tests (PostgreSQL)**:
  ```bash
  php artisan test
  ```
