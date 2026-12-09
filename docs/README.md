# ðŸ“š Documentation Hub

Welcome to the documentation repository for the **ARIES Modern Warships Platform** â€” a **100% Full Laravel 13 + Inertia.js (React) + Native DiscordPHP Monolith**.

---

## ðŸ—‚ï¸ Documentation Structure

```
docs/
â”œâ”€â”€ README.md                      # (You are here) Central Documentation Index
â”‚
â”œâ”€â”€ setup/                         # Installation, Prerequisites & Configurations
â”‚   â”œâ”€â”€ PREREQUISITES.md           # System requirements (PHP 8.3+, Composer, Node.js for Vite build)
â”‚   â”œâ”€â”€ INSTALLATION.md            # Step-by-step setup from a single root Laravel project
â”‚   â”œâ”€â”€ ENVIRONMENT_VARIABLES.md   # Complete reference for root .env variables
â”‚   â””â”€â”€ DISCORD_SETUP.md           # Discord Developer Portal, Intents, Role Hierarchy & IDs
â”‚
â”œâ”€â”€ running/                       # Execution, Supervision & Diagnostics
â”‚   â”œâ”€â”€ RUNNING_GUIDE.md           # Starting Web Admin (Inertia) & Native Discord Bot Daemon
â”‚   â”œâ”€â”€ PROCESS_MANAGEMENT.md      # 24/7 production setup with Supervisor, systemd & PM2
â”‚   â””â”€â”€ TROUBLESHOOTING.md         # Solutions for SSL/CA, Intents, Permissions, PostgreSQL & Vite
â”‚
â”œâ”€â”€ database/                      # Schemas, Migrations & Data Dictionary
â”‚   â”œâ”€â”€ DATABASE_GUIDE.md          # Multi-driver setup (PostgreSQL, MySQL, SQLite) & Eloquent ORM
â”‚   â”œâ”€â”€ SCHEMA_REFERENCE.md        # Complete ERD & table/column definitions (18 tables)
â”‚   â”œâ”€â”€ MIGRATIONS_AND_SEEDERS.md  # Laravel migrations, ShipSeeder & RestoreBackupSeeder
â”‚   â””â”€â”€ sql/                       # Archived raw SQL schema references
â”‚
â”œâ”€â”€ architecture/                  # Deep Dives into Core Systems
â”‚   â”œâ”€â”€ ARCHITECTURE.md            # Full Laravel + Inertia.js (Zero REST API) & DiscordPHP architecture
â”‚   â”œâ”€â”€ RBAC_SYSTEM.md             # Unified 1:1 Discordâ€“Web RBAC & zero-dependency CustomSelect
â”‚   â””â”€â”€ OCR_PIPELINE.md            # Dual-engine PHP OCR (Gemini 1.5 Flash Vision + OCR.space)
â”‚
â””â”€â”€ specifications/                # Original Business & Product Specifications
    â”œâ”€â”€ BRD.md                     # Business Requirements Document
    â”œâ”€â”€ PRD.md                     # Product Requirements Document
    â””â”€â”€ SRS.md                     # Software Requirements Specification
```

---

## ðŸš€ Quick Navigation

| If you want to... | Read this document |
| :--- | :--- |
| **Install everything from scratch** | [Installation Guide](setup/INSTALLATION.md) |
| **Configure `.env` variables** | [Environment Variables Guide](setup/ENVIRONMENT_VARIABLES.md) |
| **Set up Discord Bot Token, Intents & Roles** | [Discord Bot Setup](setup/DISCORD_SETUP.md) |
| **Run Web Admin + Native Discord Bot** | [Running Guide](running/RUNNING_GUIDE.md) |
| **Deploy 24/7 on a VPS** | [Process Management](running/PROCESS_MANAGEMENT.md) |
| **Understand the database tables & seeders** | [Database Guide](database/DATABASE_GUIDE.md) & [Schema Reference](database/SCHEMA_REFERENCE.md) |
| **Understand Full Laravel + Inertia (Zero REST API)** | [System Architecture](architecture/ARCHITECTURE.md) |
| **Understand 1:1 Discordâ€“Web RBAC** | [Unified RBAC System](architecture/RBAC_SYSTEM.md) |
| **Understand PHP Gemini Vision OCR** | [OCR Pipeline](architecture/OCR_PIPELINE.md) |
| **Fix runtime or SSL errors** | [Troubleshooting Guide](running/TROUBLESHOOTING.md) |

---

## ðŸ—ï¸ Monolith Components (Single Root Project)

1. **Web Admin Panel (`app/Http/Controllers/Web/` + `resources/js/`)**:
   Laravel 13 + **Inertia.js** + React 19 + TypeScript + Tailwind CSS v4. Server-driven routing with native Laravel Session & CSRF authentication â€” zero client-side REST API (`/api/*`) and zero `localStorage` tokens.
2. **Native Discord Bot Daemon (`app/Console/Commands/RunDiscordBot.php`)**:
   Powered by `team-reflex/discord-php`, running via `php artisan discord:run` with direct in-memory access to all Eloquent models (`VerificationTicket`, `VerifiedPlayer`, `RbacRole`, `BattleRecord`, `RankHistory`, `Ship`).
3. **Direct Discord REST & OCR Services (`app/Services/`)**:
   - `DiscordRestService`: Talks directly to Discord API v10 (`https://discord.com/api/v10`) using `DISCORD_TOKEN`.
   - `OcrService`: Gemini 1.5 Flash Vision primary + OCR.space Engine 2 fallback for profiles & scoreboards.
   - `TranscriptService` & `BattleRecordService`: Ticket transcript archiving (`.TXT` + Discord viewer) and ship-class leaderboards.
