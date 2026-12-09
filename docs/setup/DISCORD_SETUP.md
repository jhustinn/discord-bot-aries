# 🤖 Discord Bot Setup & Permissions

Follow this guide to register your Discord Bot, enable required gateway intents, configure role hierarchy, and copy server IDs into `.env`.

---

## 1. Create Application & Bot Token

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) and click **New Application**.
2. Open the **Bot** tab on the left sidebar.
3. Click **Reset Token**, copy the token, and place it into `.env` as `DISCORD_TOKEN`.

> [!CAUTION]
> Never commit `.env` or share your `DISCORD_TOKEN` publicly.

---

## 2. Enable Privileged Gateway Intents

Under **Bot → Privileged Gateway Intents**, enable:
- ✅ **Presence Intent**
- ✅ **Server Members Intent** *(Required for role sync, member listing, and leave cleanup)*
- ✅ **Message Content Intent** *(Required for ticket screenshot uploads, `#submissions` auto-OCR, closed-ticket lock, and `!ping`)*

Click **Save Changes**.

---

## 3. Invite Bot via OAuth2 URL Generator

1. Navigate to **OAuth2 → URL Generator**.
2. **Scopes**: `bot`, `applications.commands`.
3. **Bot Permissions**:
   - `Manage Roles` *(RBAC 1:1 sync & verified role assignment)*
   - `Manage Channels` *(Ticket creation, locking & archiving)*
   - `Kick Members`, `Ban Members`, `Moderate Members` *(Members page moderation actions)*
   - `Manage Nicknames`
   - `View Channels`, `Send Messages`, `Manage Messages`, `Embed Links`, `Attach Files`, `Read Message History`, `Add Reactions`
4. Open the generated URL and authorize the bot on your server.

---

## 4. Role Hierarchy (Critical for RBAC Sync)

In Discord Server Settings → **Roles**, drag the Bot's own role **above** every role you want the web dashboard to create, edit, assign, or revoke. Discord rejects role changes for any role positioned higher than the bot.

---

## 5. Copy IDs into `.env`

Enable **Developer Mode** in Discord (**User Settings → Advanced → Developer Mode**):
1. Right-click server icon → **Copy Server ID** → `GUILD_ID`
2. Right-click welcome channel → **Copy Channel ID** → `WELCOME_CHANNEL_ID`
3. Right-click ticket category → **Copy Category ID** → `TICKET_CATEGORY_ID`
4. Right-click archive category (optional) → **Copy Category ID** → `CLOSED_CATEGORY_ID`
5. Right-click Verified Member role → **Copy Role ID** → `VERIFIED_ROLE_ID`

---

## 6. Verify Connection & Register Slash Commands

Run the native Laravel self-test:
```bash
php artisan discord:run --test
```
This connects to Discord Gateway v10, automatically registers all **8 slash commands** (`/verify-panel`, `/verify-close`, `/verify-stats`, `/rank-check`, `/rank-history`, `/record-submit`, `/record-board`, `/rbac`) to your guild, verifies Eloquent DB counts, and cleanly disconnects.
