# ðŸ’¾ Database Architecture & Multi-Driver Guide

In the **Full Laravel 13 + Inertia React Monolith**, all persistence flows cleanly through **Laravel Eloquent ORM** â€” shared directly between the Inertia Web Controllers and the Native Discord Bot Daemon (`php artisan discord:run`).

---

## ðŸ—ï¸ Direct Eloquent Architecture (Single Source of Truth)

```mermaid
graph TD
    Bot["Native Discord Bot Daemon (php artisan discord:run)"]
    Web["Inertia Web Controllers (routes/web.php)"]
    ORM["Laravel Eloquent ORM (18 Models)"]

    subgraph Supported Databases
        PG[("PostgreSQL 14â€“17 (Primary)")]
        MySQL[("MySQL 8.0+ / MariaDB")]
        SQLite[("SQLite (Local Testing)")]
    end

    Bot -->|Direct In-Memory Calls| ORM
    Web -->|Direct In-Memory Calls| ORM
    ORM --> PG
    ORM --> MySQL
    ORM --> SQLite
```

No Supabase JS client, no duplicate JSON sync, and no REST API proxy layer are required.

---

## ðŸ”§ Configuring Database Drivers in `.env`

### Option 1: PostgreSQL (Primary / Recommended)
```env
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=discord_mw_bot
DB_USERNAME=postgres
DB_PASSWORD=your_password
```

### Option 2: MySQL / MariaDB
```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=discord_mw_bot
DB_USERNAME=root
DB_PASSWORD=your_password
```

### Option 3: SQLite
```env
DB_CONNECTION=sqlite
DB_DATABASE=database/database.sqlite
```

---

## ðŸ—„ï¸ Migrations & Legacy SQL Archive

- **Active Schema Source**: [`database/migrations/`](../../database/migrations/) â€” driver-agnostic Laravel migrations covering all 18 domain tables + Laravel framework tables (`users`, `sessions`, `cache`, `jobs`).
- **Historical SQL Reference**: [`docs/database/sql/`](sql/) â€” archived SQL scripts (`schema.sql`, `schema_v2.sql`, `schema_battle_records.sql`, `schema_rank_history.sql`) preserved for reference.
- **Seed Backup Snapshots**: [`data/`](../../data/) â€” optional JSON backup dataset imported by `RestoreBackupSeeder`.
