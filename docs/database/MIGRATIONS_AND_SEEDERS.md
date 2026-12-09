# 🔄 Migrations & Seeders Guide

All database migrations and seeders live at the repository root in `database/migrations/` and `database/seeders/`.

---

## 🐘 1. Running Laravel Migrations

```bash
# Apply all pending migrations
php artisan migrate

# Apply migrations and populate initial data
php artisan migrate --seed
```

### Fresh Rebuild (Development Only)
> [!CAUTION]
> Destroys all existing tables and data before rebuilding from scratch.
```bash
php artisan migrate:fresh --seed
```

---

## 🌱 2. Available Seeders (`database/seeders/`)

1. **`DatabaseSeeder.php`**: Master seeder runner.
2. **`ShipSeeder.php`**: Populates the `ships` table with 70+ Modern Warships vessels across all 10 ship classes, tiers, acquisition categories (`Market`, `Shop`, `Battle Pass`, `Gacha`), and OCR aliases.
3. **`RestoreBackupSeeder.php`**: Restores backup records from the root `data/` directory into PostgreSQL/MySQL/SQLite.

Run individual seeders:
```bash
php artisan db:seed --class=ShipSeeder
php artisan db:seed --class=RestoreBackupSeeder
```

---

## 🗄️ 3. Default Admin Account

On first login via `/signin`, if `admin@aries.com` does not yet exist in the `users` table, `AuthController` automatically creates it with:
- **Email**: `admin@aries.com`
- **Password**: `admin123`

Change or rotate this password in production via `php artisan tinker`:
```php
App\Models\User::where('email', 'admin@aries.com')->update(['password' => bcrypt('new-strong-password')]);
```
