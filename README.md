<div align="center">

# ⚡ ARIES Modern Warships — Full Laravel 12 + Inertia React Monolith

### Automated Discord Verification, Native DiscordPHP Bot, Gemini Vision OCR & Unified 1:1 Discord–Web RBAC

[![Laravel](https://img.shields.io/badge/Laravel-12.71.0-FF2D20?style=for-the-badge&logo=laravel&logoColor=white)](https://laravel.com/)
[![Inertia.js](https://img.shields.io/badge/Inertia.js-React_19-9553E9?style=for-the-badge&logo=inertia&logoColor=white)](https://inertiajs.com/)
[![PHP](https://img.shields.io/badge/PHP-8.2%2B-777BB4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![DiscordPHP](https://img.shields.io/badge/DiscordPHP-v10.45-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://github.com/discord-php/DiscordPHP)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

[📖 Documentation Hub](docs/README.md) · [🛠️ Installation](docs/setup/INSTALLATION.md) · [🚀 Running Guide](docs/running/RUNNING_GUIDE.md) · [💾 Database Guide](docs/database/DATABASE_GUIDE.md)

</div>

---

## 🌟 Architecture Highlights (100% Full Laravel — Zero REST API)

This project is a **single-project Full Laravel 12 Modern Monolith**:
- **Frontend inside Laravel (`resources/js/`)**: React + TypeScript + Tailwind CSS v4 powered by **Inertia.js**. Pages receive data directly from Laravel controllers on initial server load — no client-side REST API (`/api/*`), no `localStorage` tokens, and no CORS issues.
- **Native Discord Bot (`php artisan discord:run`)**: Runs 100% inside Laravel via `team-reflex/discord-php`, accessing Eloquent models (`VerificationTicket`, `VerifiedPlayer`, `RbacRole`, `BattleRecord`, `RankHistory`, `Ship`) directly in memory.
- **Direct Discord REST Integration (`App\Services\Discord\DiscordRestService`)**: Admin actions (sync roles, assign/revoke roles, member moderation, channel chat, embed builder, ticket archiving) talk straight to Discord API v10 using `DISCORD_TOKEN` — zero Node.js bridge required.
- **Built-in Dual OCR (`App\Services\OcrService`)**: Google Gemini 1.5 Flash Vision primary with OCR.space Engine 2 fallback for Modern Warships profiles (Unicode-preserving) and battle scoreboards.

---

## 📁 Project Structure

```
discord-bot-aries/
├── app/
│   ├── Console/Commands/RunDiscordBot.php     # Native Discord Bot daemon (slash commands, tickets, OCR)
│   ├── Http/
│   │   ├── Controllers/Web/                   # Pure Inertia Web Controllers (Auth, Dashboard, Tickets, Roles, Discord, Clan)
│   │   └── Middleware/HandleInertiaRequests.php
│   ├── Models/                                # Eloquent ORM models (18 models)
│   └── Services/
│       ├── Discord/DiscordRestService.php     # Direct Discord API v10 client
│       ├── OcrService.php                     # Gemini Vision + OCR.space profile & scoreboard OCR
│       ├── TranscriptService.php              # Ticket transcript archiving & .TXT export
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
│   ├── migrations/                            # All database migrations
│   └── seeders/                               # ShipSeeder, RestoreBackupSeeder, DatabaseSeeder
├── uploads/                                   # Permanent verification & scoreboard screenshots
└── docs/                                      # Complete Documentation Hub
```

---

## ⚡ Quick Start

```bash
# 1. Clone repository
git clone https://github.com/jhustinn/discord-bot-aries.git
cd discord-bot-aries

# 2. Install PHP & Frontend dependencies
composer install
npm install

# 3. Configure environment
cp .env.example .env
php artisan key:generate
# Fill DB_*, DISCORD_TOKEN, GUILD_ID, WELCOME_CHANNEL_ID, TICKET_CATEGORY_ID, VERIFIED_ROLE_ID, GEMINI_API_KEY

# 4. Run database migrations & seeders
php artisan migrate --seed

# 5. Build Inertia React assets
npm run build
```

---

## 🏃 Running the Application

* **Terminal 1 — Web Admin Panel (Laravel + Inertia)**:
  ```bash
  php artisan serve --port=8000
  ```
  Open [http://localhost:8000](http://localhost:8000) (Default admin: `admin@aries.com` / `admin123`).

* **Terminal 2 — Native Discord Bot Daemon**:
  ```bash
  php artisan discord:run
  ```
  *(Use `php artisan discord:run --test` to verify Discord Gateway & DB connectivity.)*

* **Optional (Frontend Dev Mode with Vite HMR)**:
  ```bash
  npm run dev
  ```
