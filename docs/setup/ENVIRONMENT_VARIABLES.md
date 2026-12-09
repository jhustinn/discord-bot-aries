# 🔐 Environment Variables Reference

The entire platform uses a **single `.env` file** at the repository root (copied from [`.env.example`](../../.env.example)).

---

## 1. Application & Web Server

| Variable | Required | Default | Description |
| :--- | :---: | :---: | :--- |
| `APP_NAME` | No | `"ARIES Admin"` | Display name shown in page titles and headers. |
| `APP_ENV` | **Yes** | `local` | Environment (`local`, `production`, `testing`). |
| `APP_KEY` | **Yes** | - | Encryption key generated via `php artisan key:generate`. |
| `APP_DEBUG` | **Yes** | `true` | Detailed error traces (set `false` in production). |
| `APP_URL` | **Yes** | `http://localhost:8000` | Public base URL of the Laravel Inertia application. |
| `PHP_CLI_SERVER_WORKERS` | No | `4` | Concurrent workers for `php artisan serve`. |
| `SESSION_DRIVER` | **Yes** | `file` | Laravel session storage (`file`, `database`, `redis`) for Inertia authentication. |
| `CACHE_STORE` | **Yes** | `database` | Shared cache driver (used for Discord Bot heartbeat & rate limiting). |

---

## 2. Database Configuration

| Variable | Required | Default | Description |
| :--- | :---: | :---: | :--- |
| `DB_CONNECTION` | **Yes** | `pgsql` | Database driver (`pgsql`, `mysql`, or `sqlite`). |
| `DB_HOST` | Conditional | `127.0.0.1` | Database host address. |
| `DB_PORT` | Conditional | `5432` | Database port (`5432` for PostgreSQL, `3306` for MySQL). |
| `DB_DATABASE` | **Yes** | `discord_mw_bot` | Database name (or file path for SQLite). |
| `DB_USERNAME` | Conditional | `postgres` | Database username. |
| `DB_PASSWORD` | Conditional | - | Database password. |

---

## 3. Discord Bot & Server Configuration

Used by both `php artisan discord:run` (`RunDiscordBot`) and `App\Services\Discord\DiscordRestService`.

| Variable | Required | Default | Description |
| :--- | :---: | :---: | :--- |
| `DISCORD_TOKEN` | **Yes** | - | Bot token from Discord Developer Portal. |
| `GUILD_ID` | Recommended | Auto-detected | Target Discord Server ID (auto-resolves first guild if omitted). |
| `WELCOME_CHANNEL_ID` | **Yes** | - | Channel ID for the verification panel embed. |
| `TICKET_CATEGORY_ID` | **Yes** | - | Category ID where `open-ticket-XX-*` channels are created. |
| `CLOSED_CATEGORY_ID` | No | - | Category ID where `closed-ticket-XX-*` channels are archived. |
| `VERIFIED_ROLE_ID` | **Yes** | - | Discord Role ID automatically granted to verified players. |

---

## 4. OCR Pipeline Configuration

Used by `App\Services\OcrService`.

| Variable | Required | Default | Description |
| :--- | :---: | :---: | :--- |
| `GEMINI_API_KEY` | Recommended | - | Google Gemini 1.5 Flash Vision API key (primary OCR engine). |
| `OCR_API_KEY` | No | `helloworld` | OCR.space Engine 2 API key (automatic fallback when Gemini is unavailable). |
