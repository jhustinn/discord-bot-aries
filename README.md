<div align="center">

# âš¡ ARIES Modern Warships â€” Full Laravel 13 + Inertia React Monolith

### Automated Discord Verification, Native DiscordPHP Bot, Gemini Vision OCR & Unified 1:1 Discordâ€“Web RBAC

[![Laravel](https://img.shields.io/badge/Laravel-13.46.0-FF2D20?style=for-the-badge&logo=laravel&logoColor=white)](https://laravel.com/)
[![Inertia.js](https://img.shields.io/badge/Inertia.js-React_19-9553E9?style=for-the-badge&logo=inertia&logoColor=white)](https://inertiajs.com/)
[![PHP](https://img.shields.io/badge/PHP-8.3%2B-777BB4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![DiscordPHP](https://img.shields.io/badge/DiscordPHP-v10.78-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://github.com/discord-php/DiscordPHP)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

[ðŸ“– Documentation Hub](docs/README.md) Â· [ðŸ› ï¸ Installation](docs/setup/INSTALLATION.md) Â· [ðŸš€ Running Guide](docs/running/RUNNING_GUIDE.md) Â· [ðŸ’¾ Database Guide](docs/database/DATABASE_GUIDE.md)

</div>

---

## ðŸŒŸ Architecture Highlights (100% Full Laravel â€” Zero REST API)

This project is a **single-project Full Laravel 13 Modern Monolith**:
- **Frontend inside Laravel (`resources/js/`)**: React + TypeScript + Tailwind CSS v4 powered by **Inertia.js**. Pages receive data directly from Laravel controllers on initial server load â€” no client-side REST API (`/api/*`), no `localStorage` tokens, and no CORS issues.
- **Native Discord Bot (`php artisan discord:run`)**: Runs 100% inside Laravel via `team-reflex/discord-php`, accessing Eloquent models (`VerificationTicket`, `VerifiedPlayer`, `RbacRole`, `BattleRecord`, `RankHistory`, `Ship`) directly in memory.
- **Direct Discord REST Integration (`App\Services\Discord\DiscordRestService`)**: Admin actions (sync roles, assign/revoke roles, member moderation, channel chat, embed builder, ticket archiving) talk straight to Discord API v10 using `DISCORD_TOKEN` â€” zero Node.js bridge required.
- **Built-in Dual OCR (`App\Services\OcrService`)**: Google Gemini 1.5 Flash Vision primary with OCR.space Engine 2 fallback for Modern Warships profiles (Unicode-preserving) and battle scoreboards.

---

## ðŸ“ Project Structure

```
discord-bot-aries/
â”œâ”€â”€ app/
â”‚   â”œâ”€â”€ Console/Commands/RunDiscordBot.php     # Native Discord Bot daemon (slash commands, tickets, OCR)
â”‚   â”œâ”€â”€ Http/
â”‚   â”‚   â”œâ”€â”€ Controllers/Web/                   # Pure Inertia Web Controllers (Auth, Dashboard, Tickets, Roles, Discord, Clan)
â”‚   â”‚   â””â”€â”€ Middleware/HandleInertiaRequests.php
â”‚   â”œâ”€â”€ Models/                                # Eloquent ORM models (18 models)
â”‚   â””â”€â”€ Services/
â”‚       â”œâ”€â”€ Discord/DiscordRestService.php     # Direct Discord API v10 client
â”‚       â”œâ”€â”€ OcrService.php                     # Gemini Vision + OCR.space profile & scoreboard OCR
â”‚       â”œâ”€â”€ TranscriptService.php              # Ticket transcript archiving & .TXT export
â”‚       â”œâ”€â”€ BattleRecordService.php            # Ship class leaderboards & Discord channel sync
â”‚       â””â”€â”€ MediaStorageService.php            # Local uploads/ media persistence
â”œâ”€â”€ resources/
â”‚   â”œâ”€â”€ css/app.css                            # Tailwind CSS v4 theme
â”‚   â”œâ”€â”€ views/app.blade.php                    # Inertia root blade template
â”‚   â””â”€â”€ js/
â”‚       â”œâ”€â”€ app.tsx                            # Inertia React entrypoint
â”‚       â”œâ”€â”€ layout/                            # AppLayout, AppSidebar, AppHeader
â”‚       â”œâ”€â”€ components/ui/select/              # Zero-dependency CustomSelect multi-role component
â”‚       â””â”€â”€ Pages/                             # 16 Inertia React Pages (Dashboard, Tickets, Roles, Channels, Members, Ships, Records, Players, Teams, Wars, Seasons, BotMonitor, Transcript, Settings, Users, Auth)
â”œâ”€â”€ routes/web.php                             # Pure Inertia Web Routes (Session + CSRF Auth)
â”œâ”€â”€ database/
â”‚   â”œâ”€â”€ migrations/                            # All database migrations
â”‚   â””â”€â”€ seeders/                               # ShipSeeder, RestoreBackupSeeder, DatabaseSeeder
â”œâ”€â”€ uploads/                                   # Permanent verification & scoreboard screenshots
â””â”€â”€ docs/                                      # Complete Documentation Hub
```

---

## âš¡ Quick Start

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

## ðŸƒ Running the Application

* **Terminal 1 â€” Web Admin Panel (Laravel + Inertia)**:
  ```bash
  php artisan serve --port=8000
  ```
  Open [http://localhost:8000](http://localhost:8000) (Default admin: `admin@aries.com` / `admin123`).

* **Terminal 2 â€” Native Discord Bot Daemon**:
  ```bash
  php artisan discord:run
  ```
  *(Use `php artisan discord:run --test` to verify Discord Gateway & DB connectivity.)*

* **Optional (Frontend Dev Mode with Vite HMR)**:
  ```bash
  npm run dev
  ```
