# ðŸš€ Running the Full Laravel + Inertia React Platform

Everything runs from the repository root with zero Node.js backend or REST API bridge.

---

## 1. Start the Web Admin Panel (Laravel 13 + Inertia React)

```bash
php artisan serve --port=8000
```

Access the Admin Dashboard at [http://127.0.0.1:8000](http://127.0.0.1:8000)  
Default Admin Login: `admin@aries.com` / `admin123` (protected by Laravel Session + CSRF).

---

## 2. Start the Native Discord Bot Daemon

```bash
php artisan discord:run
```

This single Laravel Artisan command handles:
- Automatic Slash Command registration (`/verify-panel`, `/verify-close`, `/verify-stats`, `/rank-check`, `/rank-history`, `/record-submit`, `/record-board`, `/rbac`)
- Interactive **Open Ticket** button & private `open-ticket-XX` channel provisioning
- Automatic profile screenshot OCR (`Gemini 1.5 Flash Vision` + `OCR.space` fallback)
- Auto scoreboard detection in `#submissions`
- Closed ticket lock enforcement & `!ping` health checks
- 30-second heartbeat cache for `/bot-monitor`

---

## 3. Optional: Frontend Hot-Reload (Development Mode)

When editing React components under `resources/js/`, run Vite dev server in a third terminal:

```bash
npm run dev
```
