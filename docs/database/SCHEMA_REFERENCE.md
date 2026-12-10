# 📑 Database Schema Reference & Eloquent Models

All 29 domain tables are separated into **7 PostgreSQL schemas** (`global`, `system`, `auth`, `discord`, `verification`, `game`, `clan`) and mapped to **25 Eloquent models** in [`app/Models/`](../../app/Models/). Every master and operational table includes `global_departemen_id` referencing `global.global_departemen(global_departemen_id)`.

---

## 📦 Complete Multi-Schema Inventory

### 0. Schema `global` (Multi-Client / Tenant Master)
| Table | Primary Key | Eloquent Model | Purpose |
| :--- | :--- | :--- | :--- |
| `global.global_departemen` | `global_departemen_id` (UUID) | `GlobalDepartemen` | Master Client / Departemen directory (`code`, `name`, `slug`, `clan_tag`, `logo_url`, `is_active`, `is_default`, `settings`). Default client: **ARIES**. |

### 1. Schema `system` (Observability & Notifications — Scoped by `global_departemen_id`)
| Table | Primary Key | Eloquent Model | Purpose |
| :--- | :--- | :--- | :--- |
| `system.system_notifications` | `system_notifications_id` (UUID) | `Notification` | Per-client admin panel alerts shared via `HandleInertiaRequests`. |
| `system.system_audit_logs` | `system_audit_logs_id` (UUID) | `AuditLog` | Per-client audit trail for RBAC syncs, moderation, and ticket events. |

### 2. Schema `auth` (Admin Auth & Unified 1:1 Discord–Web RBAC — Scoped by `global_departemen_id`)
| Table | Primary Key | Eloquent Model | Foreign Keys / Purpose |
| :--- | :--- | :--- | :--- |
| `auth.auth_users` | `auth_users_id` (BIGINT) | `User` | Admin panel accounts (`global_departemen_id`, `role` [`superadmin`\|`admin`], `auth_roles_id`, `allowed_menus` JSONB, `is_active`, `discord_users_id`, `avatar`). |
| `auth.auth_password_reset_tokens` | `email` | *(Laravel Auth)* | Password reset tokens configured in `config/auth.php`. |
| `auth.auth_roles` | `auth_roles_id` (UUID) | `RbacRole` | Per-client unified Discord–Web roles (`UNIQUE(global_departemen_id, role_slug)`). |
| `auth.auth_permissions` | `auth_permissions_id` (UUID) | `RbacPermission` | Per-client master permissions (`UNIQUE(global_departemen_id, permission_slug)`). |
| `auth.auth_role_permissions` | `auth_role_permissions_id` (UUID) | `RbacRolePermission` | Pivot (`global_departemen_id`, `auth_roles_id`, `auth_permissions_id`). |
| `auth.auth_user_roles` | `auth_user_roles_id` (UUID) | `RbacUserRole` | Multi-role member assignments (`global_departemen_id`, `discord_users_id`, `auth_roles_id`). |

### 3. Schema `discord` (Multi-Bot, Multi-Server Assignments, Studio Commands, Guilds & Directory — Scoped by `global_departemen_id`)
| Table | Primary Key | Eloquent Model | Purpose |
| :--- | :--- | :--- | :--- |
| `discord.discord_bot_settings` | `discord_bot_settings_id` (BIGINT) | `BotSetting` | **Departemen → Many Bots**: per-bot `label`, `discord_application_id`, `is_primary`, `is_active`, encrypted `discord_token`, `gemini_api_key`, profile & live presence. |
| `discord.discord_bot_servers` | `discord_bot_servers_id` (UUID) | `DiscordBotServer` | **Bot → Many Discord Servers**: links `discord_bot_settings_id` to multiple `discord_guilds_id` (`UNIQUE(discord_bot_settings_id, discord_guilds_id)`) with per-server channel/role overrides & `is_default_server`. |
| `discord.discord_bot_commands` | `discord_bot_commands_id` (UUID) | `DiscordBotCommand` | Dynamic & built-in Discord slash commands per client/bot (`name`, `description`, `handler_type`, `options_schema`, `response_template`, `embed_config`, `action_config`, `default_member_permissions`, `is_builtin`, `is_enabled`, `UNIQUE(global_departemen_id, name)`). |
| `discord.discord_guilds` | `discord_guilds_id` (VARCHAR 64) | `DiscordGuild` | Connected Discord servers linked to their `global_departemen_id`. |
| `discord.discord_users` | `discord_users_id` (VARCHAR 64) | `DiscordUser` | Discord member directory (`global_departemen_id`, `username`, `global_name`, `avatar`, `is_bot`). |

### 4. Schema `verification` (Verification Pipeline — Scoped by `global_departemen_id`)
| Table | Primary Key | Eloquent Model | Foreign Keys / Purpose |
| :--- | :--- | :--- | :--- |
| `verification.verification_tickets` | `verification_tickets_id` (UUID) | `VerificationTicket` | Submissions (`global_departemen_id`, `discord_users_id`), OCR text, screenshot URL, status. |
| `verification.verification_ticket_transcripts` | `verification_ticket_transcripts_id` (UUID) | `VerificationTicketTranscript` | Archived JSON & plaintext ticket transcripts (`global_departemen_id`, `verification_tickets_id`). |
| `verification.verification_players` | `verification_players_id` (VARCHAR) | `VerifiedPlayer` | Verified Modern Warships profiles (`global_departemen_id`, `discord_users_id`, `verification_tickets_id`). |

### 5. Schema `game` (Ships Catalog, Battle Records & Rank History — Scoped by `global_departemen_id`)
| Table | Primary Key | Eloquent Model | Foreign Keys / Purpose |
| :--- | :--- | :--- | :--- |
| `game.game_ships` | `game_ships_id` (UUID) | `Ship` | Per-client master ship catalog (`UNIQUE(global_departemen_id, name)`). |
| `game.game_battle_records` | `game_battle_records_id` (UUID) | `BattleRecord` | Damage records (`global_departemen_id`, `discord_users_id`, `verification_players_id`, `game_ships_id`). |
| `game.game_rank_histories` | `game_rank_histories_id` (UUID) | `RankHistory` | Seasonal `/rank-check` history (`UNIQUE(global_departemen_id, discord_users_id, season_number)`). |

### 6. Schema `clan` (Clan Operations — Scoped by `global_departemen_id`)
| Table | Primary Key | Eloquent Model | Foreign Keys / Purpose |
| :--- | :--- | :--- | :--- |
| `clan.clan_seasons` | `clan_seasons_id` (UUID) | `ClanSeason` | Per-client clan seasons & win/loss aggregates. |
| `clan.clan_teams` | `clan_teams_id` (UUID) | `ClanTeam` | Per-client competitive squads. |
| `clan.clan_team_members` | `clan_team_members_id` (UUID) | `TeamMember` | Squad roster (`global_departemen_id`, `clan_teams_id`, `verification_players_id`). |
| `clan.clan_wars` | `clan_wars_id` (UUID) | `ClanWar` | Scheduled & completed clan wars (`global_departemen_id`, `clan_teams_id`). |
| `clan.clan_war_rosters` | `clan_war_rosters_id` (UUID) | `WarRoster` | Per-war roster (`global_departemen_id`, `clan_wars_id`, `verification_players_id`). |
| `clan.clan_ranks` | `clan_ranks_id` (UUID) | `ClanRank` | Per-client rank tiers (`UNIQUE(global_departemen_id, rank_name)`). |
| `clan.clan_points` | `clan_points_id` (UUID) | `ClanPoint` | Player clan points (`global_departemen_id`, `verification_players_id`, `clan_seasons_id`). |
| `clan.clan_points_history` | `clan_points_history_id` (UUID) | *(SQL Ledger)* | Point transaction ledger (`global_departemen_id`, `verification_players_id`, `clan_seasons_id`). |
| `clan.clan_player_availabilities` | `clan_player_availabilities_id` (UUID) | *(SQL Schedule)* | Weekly war availability (`global_departemen_id`, `verification_players_id`). |

### 7. Schema `public` (Laravel Framework Core)
`migrations`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`.
