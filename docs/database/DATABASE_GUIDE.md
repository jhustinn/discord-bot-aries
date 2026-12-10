# 💾 PostgreSQL Multi-Schema & Multi-Client Database Architecture

In the **Full Laravel 13 + Inertia React Monolith**, all persistence flows through **Laravel Eloquent ORM (23 Models)** organized into **7 domain-separated PostgreSQL schemas** (`global`, `system`, `auth`, `discord`, `verification`, `game`, `clan`) with full **multi-client isolation by `global_departemen_id`**.

---

## 🏗️ 7-Schema Multi-Client Architecture

```mermaid
graph TD
    Bot["Native Discord Bot Daemon (php artisan discord:run)"]
    Web["Inertia Web Controllers (routes/web.php)"]
    CTX["DepartemenContext + BelongsToDepartemen Scope"]
    ORM["Laravel Eloquent ORM (23 Models)"]

    subgraph PostgreSQL ["PostgreSQL 14–17 (7 Domain Schemas + public)"]
        S_GLOB[("global\nglobal_departemen (Clients: ARIES, ...)")]
        S_SYS[("system\nNotifications & Audit Logs")]
        S_AUTH[("auth\nUsers & Unified RBAC")]
        S_DISC[("discord\nBot Settings, Guilds & Users")]
        S_VER[("verification\nTickets, Transcripts & Players")]
        S_GAME[("game\nShips, Battle Records & Rank History")]
        S_CLAN[("clan\nSeasons, Teams, Wars, Points & Ranks")]
        S_PUB[("public\nLaravel Framework Tables")]
    end

    Bot --> CTX
    Web --> CTX
    CTX --> ORM
    ORM --> S_GLOB
    S_GLOB -.->|global_departemen_id| S_SYS
    S_GLOB -.->|global_departemen_id| S_AUTH
    S_GLOB -.->|global_departemen_id| S_DISC
    S_GLOB -.->|global_departemen_id| S_VER
    S_GLOB -.->|global_departemen_id| S_GAME
    S_GLOB -.->|global_departemen_id| S_CLAN
    ORM --> S_PUB
```

---

## 📏 Strict Naming Convention & Multi-Client Isolation

| Element | Pattern | Example |
| :--- | :--- | :--- |
| **Schema** | `{domain}` | `global`, `clan`, `game` |
| **Table** | `{domain}.{domain}_{entity}` | `global.global_departemen`, `clan.clan_seasons`, `game.game_ships` |
| **Primary Key** | `{table_name}_id` | `global_departemen_id`, `clan_seasons_id`, `game_ships_id` |
| **Tenant Key** | `global_departemen_id` (UUID FK → `global.global_departemen`) | Present on all 25 domain & master tables |

- **Default Client**: `ARIES` (`code = 'ARIES'`, `is_default = true`) is seeded automatically in `global.global_departemen`, and all existing records are backfilled to its `global_departemen_id`.
- **Automatic Scoping**: Every tenant/master model uses `App\Models\Concerns\BelongsToDepartemen`, which automatically filters queries and populates `global_departemen_id` from `App\Services\DepartemenContext` (active Web session switcher or Discord guild ID).

---

## 🔧 PostgreSQL Configuration in `.env`

```env
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=discord_mw_bot
DB_USERNAME=postgres
DB_PASSWORD=your_password
DB_SEARCH_PATH=public,global,system,auth,discord,verification,game,clan
```
