# 📑 Database Schema Reference & Eloquent Models

All domain tables are managed via Laravel migrations in `database/migrations/` and mapped to Eloquent models in `app/Models/`.

---

## 🗂️ Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    DISCORD_USERS ||--o{ VERIFICATION_TICKETS : submits
    VERIFIED_PLAYERS ||--o{ BATTLE_RECORDS : logs
    VERIFIED_PLAYERS ||--o{ RANK_HISTORY : tracks
    VERIFIED_PLAYERS ||--o{ TEAM_MEMBERS : joins
    VERIFIED_PLAYERS ||--o{ WAR_ROSTER : plays
    VERIFIED_PLAYERS ||--o{ RBAC_USER_ROLES : assigned

    CLAN_TEAMS ||--o{ TEAM_MEMBERS : has
    CLAN_WARS ||--o{ WAR_ROSTER : rosters

    RBAC_ROLES ||--o{ RBAC_ROLE_PERMISSIONS : grants
    RBAC_PERMISSIONS ||--o{ RBAC_ROLE_PERMISSIONS : linked
    RBAC_ROLES ||--o{ RBAC_USER_ROLES : assigned_to
```

---

## 📦 Complete Eloquent Models Inventory (`app/Models/`)

| Model | Table | Primary Key | Purpose |
| :--- | :--- | :--- | :--- |
| `User` | `users` | `id` | Admin panel authentication (Laravel Session Auth). |
| `DiscordUser` | `discord_users` | `user_id` | Verified Discord users directory. |
| `VerificationTicket` | `verification_tickets` | `ticket_id` (UUID) | Verification submissions, OCR data, screenshot URL, status (`PENDING`, `APPROVED`, `REJECTED`, `CLOSED`). |
| `VerifiedPlayer` | `verified_players` | `player_id` | Modern Warships verified player profiles, level, clan tag, region, timezone. |
| `BattleRecord` | `battle_records` | `id` (UUID) | End-of-battle scoreboard records (`ship_name`, `ship_class`, `damage`, `kills`, `assists`, `is_ship_record`). |
| `RankHistory` | `rank_history` | `id` (UUID) | Seasonal `/rank-check` submissions (unique per `discord_user_id` + `season_number`). |
| `Ship` | `ships` | `id` (UUID) | Master Modern Warships catalog (`name`, `class`, `tier`, `category`, `country`, `aliases[]`). |
| `ClanTeam` | `clan_teams` | `team_id` (UUID) | Competitive clan squads (`team_name`, `team_tier`, `max_members`). |
| `TeamMember` | `team_members` | `id` (UUID) | Squad membership pivot (`team_id`, `player_id`, `role`). |
| `ClanWar` | `clan_wars` | `war_id` (UUID) | Scheduled & completed clan wars (`opponent_name`, `war_type`, `scheduled_at`, `status`, `result`). |
| `WarRoster` | `war_roster` | `id` (UUID) | Per-war player availability & loadout roster. |
| `ClanSeason` | `clan_season` | `season_id` (UUID) | Clan season records & win/loss aggregates. |
| `ClanPoint` | `clan_points` | `id` (UUID) | Player seasonal & lifetime clan points leaderboard. |
| `ClanRank` | `clan_ranks` | `id` (UUID) | Clan rank tier definitions & point thresholds. |
| `RbacRole` | `rbac_roles` | `role_id` (UUID) | Unified 1:1 Discord–Web roles (`discord_role_id`, `color`, `icon`, `is_system`). |
| `RbacPermission` | `rbac_permissions` | `permission_id` (UUID) | Granular capability slugs grouped by category. |
| `RbacRolePermission` | `rbac_role_permissions` | `id` (UUID) | Role-to-permission pivot table. |
| `RbacUserRole` | `rbac_user_roles` | `id` (UUID) | Multi-role member assignments (`user_id` ↔ `role_id`). |
| `Notification` | `notifications` | `id` (UUID) | Admin panel notifications shared via `HandleInertiaRequests`. |
| `AuditLog` | `audit_logs` | `id` (UUID) | Audit trail & archived JSON ticket transcripts (`action = 'TICKET_ARCHIVED'`). |
