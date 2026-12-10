<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        if (!$this->columnExists('auth', 'auth_users', 'role')) {
            DB::statement("ALTER TABLE auth.auth_users ADD COLUMN role VARCHAR(32) NOT NULL DEFAULT 'admin'");
            // Existing accounts (e.g. default owner admin@aries.com) become superadmin
            DB::statement("UPDATE auth.auth_users SET role = 'superadmin'");
        }

        if (!$this->columnExists('auth', 'auth_users', 'auth_roles_id')) {
            DB::statement('ALTER TABLE auth.auth_users ADD COLUMN auth_roles_id UUID NULL');
        }

        if (!$this->columnExists('auth', 'auth_users', 'allowed_menus')) {
            DB::statement('ALTER TABLE auth.auth_users ADD COLUMN allowed_menus JSONB NULL');
        }

        if (!$this->columnExists('auth', 'auth_users', 'is_active')) {
            DB::statement('ALTER TABLE auth.auth_users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT true');
        }

        DB::statement('CREATE INDEX IF NOT EXISTS idx_au_role ON auth.auth_users (role)');

        $fkExists = DB::selectOne(
            "SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = 'auth' AND table_name = 'auth_users' AND constraint_name = 'fk_au_rbac_role' LIMIT 1"
        );
        if (!$fkExists) {
            DB::statement('ALTER TABLE auth.auth_users ADD CONSTRAINT fk_au_rbac_role FOREIGN KEY (auth_roles_id) REFERENCES auth.auth_roles (auth_roles_id) ON DELETE SET NULL');
        }
    }

    public function down(): void
    {
        // Forward-only RBAC upgrade
    }

    private function columnExists(string $schema, string $table, string $column): bool
    {
        $row = DB::selectOne(
            'SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ? LIMIT 1',
            [$schema, $table, $column]
        );
        return $row !== null;
    }
};
