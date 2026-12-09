# 📚 Documentation Hub

Welcome to the documentation repository for the **ARIES Modern Warships Platform** — a **100% Full Laravel 12 + Inertia.js (React) + Native DiscordPHP Monolith**.

---

## 🗂️ Documentation Structure

```
docs/
├── README.md                      # (You are here) Central Documentation Index
│
├── setup/                         # Installation, Prerequisites & Configurations
│   ├── PREREQUISITES.md           # System requirements (PHP 8.2+, Composer, Node.js for Vite build)
│   ├── INSTALLATION.md            # Step-by-step setup from a single root Laravel project
│   ├── ENVIRONMENT_VARIABLES.md   # Complete reference for root .env variables
│   └── DISCORD_SETUP.md           # Discord Developer Portal, Intents, Role Hierarchy & IDs
│
├── running/                       # Execution, Supervision & Diagnostics
│   ├── RUNNING_GUIDE.md           # Starting Web Admin (Inertia) & Native Discord Bot Daemon
│   ├── PROCESS_MANAGEMENT.md      # 24/7 production setup with Supervisor, systemd & PM2
│   └── TROUBLESHOOTING.md         # Solutions for SSL/CA, Intents, Permissions, PostgreSQL & Vite
│
├── database/                      # Schemas, Migrations & Data Dictionary
│   ├── DATABASE_GUIDE.md          # Multi-driver setup (PostgreSQL, MySQL, SQLite) & Eloquent ORM
│   ├── SCHEMA_REFERENCE.md        # Complete ERD & table/column definitions (18 tables)
│   ├── MIGRATIONS_AND_SEEDERS.md  # Laravel migrations, ShipSeeder & RestoreBackupSeeder
│   └── sql/                       # Archived raw SQL schema references
│
├── architecture/                  # Deep Dives into Core Systems
│   ├── ARCHITECTURE.md            # Full Laravel + Inertia.js (Zero REST API) & DiscordPHP architecture
│   ├── RBAC_SYSTEM.md             # Unified 1:1 Discord–Web RBAC & zero-dependency CustomSelect
│   └── OCR_PIPELINE.md            # Dual-engine PHP OCR (Gemini 1.5 Flash Vision + OCR.space)
│
└── specifications/                # Original Business & Product Specifications
    ├── BRD.md                     # Business Requirements Document
    ├── PRD.md                     # Product Requirements Document
    └── SRS.md                     # Software Requirements Specification
```

---

## 🚀 Quick Navigation

| If you want to... | Read this document |
| :--- | :--- |
| **Install everything from scratch** | [Installation Guide](setup/INSTALLATION.md) |
| **Configure `.env` variables** | [Environment Variables Guide](setup/ENVIRONMENT_VARIABLES.md) |
| **Set up Discord Bot Token, Intents & Roles** | [Discord Bot Setup](setup/DISCORD_SETUP.md) |
| **Run Web Admin + Native Discord Bot** | [Running Guide](running/RUNNING_GUIDE.md) |
| **Deploy 24/7 on a VPS** | [Process Management](running/PROCESS_MANAGEMENT.md) |
| **Understand the database tables & seeders** | [Database Guide](database/DATABASE_GUIDE.md) & [Schema Reference](database/SCHEMA_REFERENCE.md) |
| **Understand Full Laravel + Inertia (Zero REST API)** | [System Architecture](architecture/ARCHITECTURE.md) |
| **Understand 1:1 Discord–Web RBAC** | [Unified RBAC System](architecture/RBAC_SYSTEM.md) |
| **Understand PHP Gemini Vision OCR** | [OCR Pipeline](architecture/OCR_PIPELINE.md) |
| **Fix runtime or SSL errors** | [Troubleshooting Guide](running/TROUBLESHOOTING.md) |

---

## 🏗️ Monolith Components (Single Root Project)

1. **Web Admin Panel (`app/Http/Controllers/Web/` + `resources/js/`)**:
   Laravel 12 + **Inertia.js** + React 19 + TypeScript + Tailwind CSS v4. Server-driven routing with native Laravel Session & CSRF authentication — zero client-side REST API (`/api/*`) and zero `localStorage` tokens.
2. **Native Discord Bot Daemon (`app/Console/Commands/RunDiscordBot.php`)**:
   Powered by `team-reflex/discord-php`, running via `php artisan discord:run` with direct in-memory access to all Eloquent models (`VerificationTicket`, `VerifiedPlayer`, `RbacRole`, `BattleRecord`, `RankHistory`, `Ship`).
3. **Direct Discord REST & OCR Services (`app/Services/`)**:
   - `DiscordRestService`: Talks directly to Discord API v10 (`https://discord.com/api/v10`) using `DISCORD_TOKEN`.
   - `OcrService`: Gemini 1.5 Flash Vision primary + OCR.space Engine 2 fallback for profiles & scoreboards.
   - `TranscriptService` & `BattleRecordService`: Ticket transcript archiving (`.TXT` + Discord viewer) and ship-class leaderboards.
