# 🛡️ Unified 1:1 Role-Based Access Control (RBAC) System

In the ARIES platform, **Discord Server Roles and Web RBAC Roles are unified 1:1** and synchronized directly from Laravel via `App\Services\Discord\DiscordRestService`.

---

## 🎯 Design Principle: Discord Role = Web Role

- Every server role (excluding Discord's internal `@everyone`) maps 1:1 to an `RbacRole` row in PostgreSQL (`discord_role_id` ↔ `role_id`).
- A member can hold **multiple roles simultaneously** (`rbac_user_roles`).
- Creating, editing, deleting, assigning, or revoking a role in [`RoleController.php`](../../app/Http/Controllers/Web/RoleController.php) immediately executes the matching Discord REST API v10 mutation (`POST/PATCH/DELETE /guilds/{guildId}/roles`, `PUT/DELETE /guilds/{guildId}/members/{userId}/roles/{roleId}`).
- Bidirectional **Sync Discord Roles** (`POST /roles/sync-discord`) imports Discord roles & member assignments into PostgreSQL and pushes any unlinked web roles to Discord.

---

## 🗂️ Unified 2-Tab Interface (`resources/js/Pages/Roles/Index.tsx`)

1. **🛡️ Roles & Permissions**:
   - Unified role cards displaying icon, hex color, permission count, member count, and Discord sync badge.
   - Interactive **Permissions Matrix Modal** grouped by category with bulk "Toggle All".
2. **👥 Member Assignments**:
   - Multi-role table grouping all assigned roles per member as interactive color chips with inline revoke (`✕`).
   - **Assign Multi-Role Modal** powered by our reusable `CustomSelect` component.

---

## 🧩 Reusable Component: `CustomSelect`

Located at [`resources/js/components/ui/select/CustomSelect.tsx`](../../resources/js/components/ui/select/CustomSelect.tsx):
- **Zero External Dependencies**: Pure React + Tailwind CSS (no Radix UI or HeadlessUI).
- **Multi-Select**: Checkboxes, removable chip tags, "Select All", and "Clear".
- **Instant Search**: Client-side search across labels and descriptions.
- **Smart Placement**: `placement="auto" | "top" | "bottom"` prevents dropdown clipping inside modals.
