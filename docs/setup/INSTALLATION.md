# ðŸ› ï¸ Step-by-Step Installation Guide (Full Laravel 13 + Inertia React Monolith)

Follow these steps to install and run the entire platform from a single Laravel project at the repository root.

---

## 1. Clone the Repository

```bash
git clone https://github.com/jhustinn/discord-bot-aries.git
cd discord-bot-aries
```

---

## 2. Install Dependencies (PHP & Frontend Assets)

```bash
composer install
npm install
```

---

## 3. Configure Environment Variables

```bash
# Windows (PowerShell)
Copy-Item .env.example .env

# Linux / macOS
cp .env.example .env

# Generate Laravel encryption key
php artisan key:generate
```

Edit `.env` with your PostgreSQL/MySQL/SQLite database credentials, `DISCORD_TOKEN`, `GUILD_ID`, `WELCOME_CHANNEL_ID`, `TICKET_CATEGORY_ID`, `VERIFIED_ROLE_ID`, and `GEMINI_API_KEY`.

---

## 4. Initialize Database & Seeders

```bash
php artisan migrate --seed
```

---

## 5. Build Inertia React Frontend Assets

```bash
npm run build
```

---

## 6. Verify Native Discord Bot & Tests

```bash
# Test Discord Gateway, slash command registration & Eloquent DB access
php artisan discord:run --test

# Run Inertia full-stack feature tests
php artisan test
```
