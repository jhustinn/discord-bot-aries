# ðŸ©º Troubleshooting Guide

Common errors and exact fixes for the **Full Laravel 13 + Inertia React + DiscordPHP Monolith**.

---

## 1. SSL / cURL Certificate Error (`cURL error 60: unable to get local issuer certificate`)

- **Cause**: On Windows or behind corporate/local proxies, PHP's `curl.cainfo` may point to a missing/outdated certificate file.
- **Built-in Fix**: [`app/Providers/AppServiceProvider.php`](../../app/Providers/AppServiceProvider.php) automatically configures Laravel's `Http::globalOptions()` using `CURL_CA_BUNDLE` / `SSL_CERT_FILE` environment variables if present, falling back to `composer/ca-bundle` (`CaBundle::getSystemCaRootBundlePath()`).
- **If it still occurs**: Run `composer install` to ensure `composer/ca-bundle` is installed, then run `php artisan optimize:clear`.

---

## 2. Discord Bot Issues

### `DisallowedIntents` on `php artisan discord:run`
- Enable **Server Members Intent** and **Message Content Intent** in the Discord Developer Portal â†’ **Bot** tab, save, and restart `php artisan discord:run`.

### `Missing Permissions` (HTTP 403 / Code 50013) when Syncing or Assigning Roles
- Open Discord Server Settings â†’ **Roles** and drag the Bot's role **above** all roles it needs to manage.

### Bot Monitor Shows `REST Active (Daemon Stopped)`
- The web panel can still query Discord REST API (`DiscordRestService`), but the real-time Gateway daemon is not running.
- Start the daemon in a terminal or Supervisor:
  ```bash
  php artisan discord:run
  ```
- The daemon writes a heartbeat to Laravel Cache every 30 seconds (`discord_bot_heartbeat`).

---

## 3. Inertia & Frontend Build Issues

### Blank Page or `Vite manifest not found`
- Compile the Inertia React assets:
  ```bash
  npm install
  npm run build
  ```
- Verify `public/build/manifest.json` exists.

### Page Stays Cached After Updating Routes or `.env`
```bash
php artisan optimize:clear
```

### `CustomSelect` Dropdown Clipped Inside a Modal
- Ensure modal containers use `overflow-visible` and pass `placement="top"` on `CustomSelect` when positioned near the bottom of a dialog.

---

## 4. Database & Testing Issues

### `could not find driver` on `php artisan test`
- Ensure your PHP CLI has the PDO driver enabled (`pdo_pgsql` for PostgreSQL, `pdo_mysql` for MySQL, or `pdo_sqlite` for SQLite) matching `DB_CONNECTION` in `.env`.
- Check `phpunit.xml` does not override `DB_CONNECTION` to a driver not installed on your PHP binary.

### Login Issues on `/signin`
- Default admin credentials (`admin@aries.com` / `admin123`) are automatically seeded on first login attempt if no `admin@aries.com` user exists in the `users` table.
- Ensure `SESSION_DRIVER=file` (or run `php artisan migrate` for `sessions` table) and `storage/framework/sessions/` is writable.
