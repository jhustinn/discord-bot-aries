# ⚙️ Production Process Management (systemd, Supervisor & PM2)

For 24/7 deployment on a VPS, run the Laravel Web Server (Nginx + PHP-FPM) alongside the persistent Native Discord Bot daemon (`php artisan discord:run`).

---

## 🐧 Option 1: Linux `systemd` (Recommended for VPS)

### 1. Native Discord Bot Service (`/etc/systemd/system/aries-bot.service`)
```ini
[Unit]
Description=ARIES Modern Warships Discord Bot (Laravel DiscordPHP)
After=network.target postgresql.service

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/discord-bot-aries
ExecStart=/usr/bin/php artisan discord:run
Restart=always
RestartSec=5
Environment=APP_ENV=production

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl daemon-reload
sudo systemctl enable aries-bot
sudo systemctl start aries-bot
sudo systemctl status aries-bot
```

### 2. Web Admin Panel via Nginx + PHP-FPM
Configure Nginx with `root /var/www/discord-bot-aries/public;` and route all non-file requests to `index.php?$query_string`.
Remember to build assets and cache Laravel config on deploy:
```bash
composer install --no-dev --optimize-autoloader
npm ci && npm run build
php artisan migrate --force
php artisan optimize
```

---

## 🛡️ Option 2: Supervisor (`/etc/supervisor/conf.d/aries-bot.conf`)

```ini
[program:aries-bot]
process_name=%(program_name)s
command=php /var/www/discord-bot-aries/artisan discord:run
autostart=true
autorestart=true
stopasgroup=true
killasgroup=true
user=www-data
redirect_stderr=true
stdout_logfile=/var/www/discord-bot-aries/storage/logs/discord-bot.log
stopwaitsecs=10
```

Apply with:
```bash
sudo supervisorctl reread
sudo supervisorctl update
sudo supervisorctl start aries-bot
```

---

## 🚀 Option 3: PM2 (`ecosystem.config.js` — Windows / Cross-Platform)

```javascript
module.exports = {
  apps: [
    {
      name: 'aries-discord-bot',
      script: 'artisan',
      interpreter: 'php',
      args: 'discord:run',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
    },
    {
      name: 'aries-web-panel',
      script: 'artisan',
      interpreter: 'php',
      args: 'serve --host=0.0.0.0 --port=8000 --no-reload',
      instances: 1,
      autorestart: true,
      watch: false,
    },
  ],
};
```
