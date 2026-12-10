# 📑 Database Schema Reference & Eloquent Models

All 26 domain tables are separated into **6 PostgreSQL schemas** (`system`, `auth`, `discord`, `verification`, `game`, `clan`) and mapped to **22 Eloquent models** in [`app/Models/`](../../app/Models/).

---

## 🗂️ Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    DISCORD_GUILDS ||--o{ DISCORD_BOT_SETTINGS : configures
    DISCORD_USERS ||--o{ AUTH_USERS : links
    DISCORD_USERS ||--o{ AUTH_USER_ROLES : assigned
    DISCORD_USERS ||--o{ VERIFICATION_TICKETS : submits
    DISCORD_USERS ||--o{ VERIFICATION_PLAYERS : owns
    DISCORD_USERS ||--o{ GAME_BATTLE_RECORDS : submits
    DISCORD_USERS ||--o{ GAME_RANK_HISTORIES : tracks

    AUTH_ROLES ||--o{ AUTH_ROLE_PERMISSIONS : grants
    AUTH_PERMISSIONS ||--o{ AUTH_ROLE_PERMISSIONS : linked
    AUTH_ROLES ||--o{ AUTH_USER_ROLES : assigned_to

    VERIFICATION_TICKETS ||--o{ VERIFICATION_TICKET_TRANSCRIPTS : archives
    VERIFICATION_TICKETS ||--o| VERIFICATION_PLAYERS : approves

    GAME_SHIPS ||--o{ GAME_BATTLE_RECORDS : featured_in

    VERIFICATION_PLAYERS ||--o{ CLAN_TEAM_MEMBERS : joins
    VERIFICATION_PLAYERS ||--o{ CLAN_WAR_ROSTERS : plays
    VERIFICATION_PLAYERS ||--o{ CLAN_POINTS : earns
    VERIFICATION_PLAYERS ||--o{ CLAN_POINTS_HISTORY : logs
    VERIFICATION_PLAYERS ||--o{ CLAN_PLAYER_AVAILABILITIES : schedules

    CLAN_TEAMS ||--o{ CLAN_TEAM_MEMBERS : has
    CLAN_TEAMS ||--o{ CLAN_WARS : competes_in
    CLAN_WARS ||--o{ CLAN_WAR_ROSTERS : rosters
    CLAN_SEASONS ||--o{ CLAN_POINTS : tracks
```

---

## 📦 Complete Multi-Schema Inventory

### 1. Schema `system` (Observability & Notifications)
| Table | Primary Key | Eloquent Model | Purpose |
| :--- | :--- | :--- | :--- |
| `system.system_notifications` | `system_notifications_id` (UUID) | `Notification` | Admin panel alerts shared globally via `HandleInertiaRequests`. |
| `system.system_audit_logs` | `system_audit_logs_id` (UUID) | `AuditLog` | Lean audit trail for RBAC syncs, moderation, and ticket events. |

### 2. Schema `auth` (Admin Auth & Unified 1:1 Discord–Web RBAC)
| Table | Primary Key | Eloquent Model | Foreign Keys / Purpose |
| :--- | :--- | :--- | :--- |
| `auth.auth_users` | `auth_users_id` (BIGINT) | `User` | Admin panel accounts (`discord_users_id`, `avatar`, Laravel session auth). |
| `auth.auth_password_reset_tokens` | `email` | *(Laravel Auth)* | Password reset tokens configured in `config/auth.php`. |
| `auth.auth_roles` | `auth_roles_id` (UUID) | `RbacRole` | Unified 1:1 Discord–Web roles (`discord_role_id`, `color`, `icon`, `is_system`). |
| `auth.auth_permissions` | `auth_permissions_id` (UUID) | `RbacPermission` | Granular capability slugs grouped by category. |
| `auth.auth_role_permissions` | `auth_role_permissions_id` (UUID) | `RbacRolePermission` | Pivot (`auth_roles_id` → `auth.auth_roles`, `auth_permissions_id` → `auth.auth_permissions`). |
| `auth.auth_user_roles` | `auth_user_roles_id` (UUID) | `RbacUserRole` | Multi-role member assignments (`discord_users_id`, `auth_roles_id` → `auth.auth_roles`). |

### 3. Schema `discord` (Bot Configuration, Guilds & Directory)
| Table | Primary Key | Eloquent Model | Purpose |
| :--- | :--- | :--- | :--- |
| `discord.discord_bot_settings` | `discord_bot_settings_id` (BIGINT) | `BotSetting` | Encrypted `discord_token`, `gemini_api_key`, `guild_id`, category/role IDs managed from `/bot-monitor`. |
| `discord.discord_guilds` | `discord_guilds_id` (VARCHAR 64) | `DiscordGuild` | Connected Discord servers auto-synced on `discord:run` startup. |
| `discord.discord_users` | `discord_users_id` (VARCHAR 64) | `DiscordUser` | Discord member directory (`username`, `global_name`, `avatar`, `is_bot`, `is_verified`). |

### 4. Schema `verification` (Verification Pipeline & Transcripts)
| Table | Primary Key | Eloquent Model | Foreign Keys / Purpose |
| :--- | :--- | :--- | :--- |
| `verification.verification_tickets` | `verification_tickets_id` (UUID) | `VerificationTicket` | Submissions (`discord_users_id`), OCR text, screenshot URL, status (`PENDING`/`APPROVED`/`REJECTED`/`CLOSED`). |
| `verification.verification_ticket_transcripts` | `verification_ticket_transcripts_id` (UUID) | `VerificationTicketTranscript` | Dedicated archived JSON & plaintext ticket transcripts (`verification_tickets_id` → `verification.verification_tickets`). |
| `verification.verification_players` | `verification_players_id` (VARCHAR) | `VerifiedPlayer` | Verified Modern Warships profiles (`discord_users_id`, `verification_tickets_id`, level, clan tag, region, timezone). |

### 5. Schema `game` (Modern Warships Catalog, Scoreboards & Ranks)
| Table | Primary Key | Eloquent Model | Foreign Keys / Purpose |
| :--- | :--- | :--- | :--- |
| `game.game_ships` | `game_ships_id` (UUID) | `Ship` | Master Modern Warships catalog (`name`, `class`, `tier`, `category`, `country`, `aliases[]`). |
| `game.game_battle_records` | `game_battle_records_id` (UUID) | `BattleRecord` | End-of-battle damage records (`discord_users_id`, `verification_players_id`, `game_ships_id` → `game.game_ships`). |
| `game.game_rank_histories` | `game_rank_histories_id` (UUID) | `RankHistory` | Seasonal `/rank-check` history (`discord_users_id`, `verification_players_id`, `season_number`). |

### 6. Schema `clan` (Competitive Clan Operations)
| Table | Primary Key | Eloquent Model | Foreign Keys / Purpose |
| :--- | :--- | :--- | :--- |
| `clan.clan_seasons` | `clan_seasons_id` (UUID) | `ClanSeason` | Clan seasons (`season_number`, win/loss aggregates, dates, status). |
| `clan.clan_teams` | `clan_teams_id` (UUID) | `ClanTeam` | Competitive squads (`team_name`, `team_tier`, `max_members`). |
| `clan.clan_team_members` | `clan_team_members_id` (UUID) | `TeamMember` | Squad roster (`clan_teams_id` → `clan.clan_teams`, `verification_players_id`). |
| `clan.clan_wars` | `clan_wars_id` (UUID) | `ClanWar` | Scheduled & completed clan wars (`clan_teams_id`, opponent, score, result). |
| `clan.clan_war_rosters` | `clan_war_rosters_id` (UUID) | `WarRoster` | Per-war player roster (`clan_wars_id` → `clan.clan_wars`, `verification_players_id`). |
| `clan.clan_ranks` | `clan_ranks_id` (UUID) | `ClanRank` | Clan rank tiers, point thresholds, and `discord_role_id`. |
| `clan.clan_points` | `clan_points_id` (UUID) | `ClanPoint` | Player seasonal & lifetime clan points (`verification_players_id`, `clan_seasons_id`). |
| `clan.clan_points_history` | `clan_points_history_id` (UUID) | *(SQL Ledger)* | Point transaction ledger (`verification_players_id`, `clan_seasons_id`). |
| `clan.clan_player_availabilities` | `clan_player_availabilities_id` (UUID) | *(SQL Schedule)* | Player weekly war availability (`verification_players_id`). |

### 7. Schema `public` (Laravel Framework Core)
`migrations`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`.
