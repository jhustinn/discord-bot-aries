# 💾 PostgreSQL Multi-Schema Database Architecture

In the **Full Laravel 13 + Inertia React Monolith**, all persistence flows through **Laravel Eloquent ORM (22 Models)** organized into **6 domain-separated PostgreSQL schemas**, shared directly in memory between the Inertia Web Controllers (`routes/web.php`) and the Native DiscordPHP Bot Daemon (`php artisan discord:run`).

---

## 🏗️ 6-Schema Domain Architecture

```mermaid
graph TD
    Bot["Native Discord Bot Daemon (php artisan discord:run)"]
    Web["Inertia Web Controllers (routes/web.php)"]
    ORM["Laravel Eloquent ORM (22 Models)"]

    subgraph PostgreSQL ["PostgreSQL 14–17 (Multi-Schema)"]
        S_SYS[("system\nNotifications & Audit Logs")]
        S_AUTH[("auth\nUsers & Unified RBAC")]
        S_DISC[("discord\nBot Settings, Guilds & Users")]
        S_VER[("verification\nTickets, Transcripts & Players")]
        S_GAME[("game\nShips, Battle Records & Rank History")]
        S_CLAN[("clan\nSeasons, Teams, Wars, Points & Ranks")]
        S_PUB[("public\nLaravel Framework Tables")]
    end

    Bot -->|Direct In-Memory Calls| ORM
    Web -->|Direct In-Memory Calls| ORM
    ORM --> S_SYS
    ORM --> S_AUTH
    ORM --> S_DISC
    ORM --> S_VER
    ORM --> S_GAME
    ORM --> S_CLAN
    ORM --> S_PUB
```

---

## 📏 Strict Naming Convention

Every domain table follows a uniform, self-documenting PostgreSQL naming convention:

| Element | Pattern | Example (`clan` schema) |
| :--- | :--- | :--- |
| **Schema** | `{domain}` | `clan` |
| **Table** | `{domain}.{domain}_{entity_plural}` | `clan.clan_seasons` |
| **Primary Key** | `{table_name}_id` | `clan_seasons_id` |
| **Foreign Key** | `{referenced_table_name}_id` | `clan_teams_id`, `verification_players_id`, `game_ships_id` |

> [!NOTE]
> Laravel framework plumbing tables (`migrations`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`) intentionally stay in the default `public` schema so Artisan and Queue/Cache drivers work out of the box.

---

## 🔧 PostgreSQL Configuration in `.env`

```env
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=discord_mw_bot
DB_USERNAME=postgres
DB_PASSWORD=your_password
DB_SEARCH_PATH=public,system,auth,discord,verification,game,clan
```

Setting `DB_SEARCH_PATH` in [`config/database.php`](../../config/database.php) ensures that `php artisan migrate`, `php artisan migrate:fresh`, and PHPUnit's `RefreshDatabase` cleanly manage all 7 schemas (`public` + 6 domain schemas).

---

## 🗄️ Migrations & Seed Data

- **Active Schema Source**: [`database/migrations/`](../../database/migrations/) — includes the zero-data-loss multi-schema migration [`2026_12_10_020000_redesign_multi_schema_database.php`](../../database/migrations/2026_12_10_020000_redesign_multi_schema_database.php).
- **Historical SQL Reference**: [`docs/database/sql/`](sql/) — archived legacy SQL scripts preserved for historical reference.
- **Seed Backup Snapshots**: [`data/`](../../data/) — optional JSON backup dataset imported and mapped automatically by `RestoreBackupSeeder`.
