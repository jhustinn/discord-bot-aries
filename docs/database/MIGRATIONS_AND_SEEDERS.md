# 🔄 Migrations & Seeders Guide

All database migrations and seeders live at the repository root in `database/migrations/` and `database/seeders/`.

---

## 🐘 1. Running Laravel Migrations (Zero-Data-Loss Multi-Schema Upgrade)

```bash
# Apply all pending migrations (safely moves existing public.* tables into the 6 schemas without data loss)
php artisan migrate --force

# Apply migrations and populate initial ship catalog + backup data
php artisan migrate --seed
```

The migration [`2026_12_10_020000_redesign_multi_schema_database.php`](../../database/migrations/2026_12_10_020000_redesign_multi_schema_database.php):
1. Creates the 6 PostgreSQL schemas (`system`, `auth`, `discord`, `verification`, `game`, `clan`).
2. Moves existing `public.*` domain tables into their target schemas and renames tables and primary/foreign key columns (`{schema}_{entity}` / `{table}_id`) in place with zero data loss.
3. Creates `discord.discord_guilds` and `verification.verification_ticket_transcripts`, automatically migrating historical `TICKET_ARCHIVED` payloads out of `system.system_audit_logs`.
4. Adds foreign key constraints and composite indexes across schemas, and drops legacy `public.personal_access_tokens`.

### Fresh Rebuild (Development Only)
> [!CAUTION]
> Destroys all existing tables across all 7 schemas (`public,system,auth,discord,verification,game,clan`) before rebuilding from scratch.
```bash
php artisan migrate:fresh --seed
```

---

## 🧪 2. Testing Against PostgreSQL

PHPUnit is configured in [`phpunit.xml`](../../phpunit.xml) to run against an isolated PostgreSQL test database (`discord_mw_bot_test`) so `RefreshDatabase` never touches your local development database (`discord_mw_bot`).

```bash
# Create the test database once on PostgreSQL:
createdb -U postgres discord_mw_bot_test

# Run the full test suite (all 14 Inertia pages + multi-schema CRUD & relations):
php artisan test
```

GitHub Actions CI ([`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)) spins up a real **PostgreSQL 17** service container (`postgres:17-alpine`) to validate all migrations, FKs, and Inertia pages on every push.

---

## 🌱 3. Available Seeders (`database/seeders/`)

1. **`DatabaseSeeder.php`**: Master seeder runner.
2. **`ShipSeeder.php`**: Populates `game.game_ships` with Modern Warships vessels across all 10 ship classes, tiers, acquisition categories (`Market`, `Shop`, `Battle Pass`, `Gacha`), and OCR aliases.
3. **`RestoreBackupSeeder.php`**: Automatically maps legacy backup JSON files in `data/` into the new 6-schema tables and `{table}_id` column names.

Run individual seeders:
```bash
php artisan db:seed --class=ShipSeeder
php artisan db:seed --class=RestoreBackupSeeder
```

---

## 🗄️ 4. Default Admin Account

On first login via `/signin`, if `admin@aries.com` does not yet exist in `auth.auth_users`, `AuthController` automatically creates it with:
- **Email**: `admin@aries.com`
- **Password**: `admin123`

Change or rotate this password in production via `php artisan tinker`:
```php
App\Models\User::where('email', 'admin@aries.com')->update(['password' => bcrypt('new-strong-password')]);
```
