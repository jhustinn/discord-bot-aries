import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

interface DiscordUser {
    user_id: string;
    username: string;
    joined_at: string | null;
}

export default function UsersIndex({ users }: { users: DiscordUser[] }) {
    const [search, setSearch] = useState('');

    const filtered = users.filter(
        (u) =>
            u.username.toLowerCase().includes(search.toLowerCase()) ||
            u.user_id.includes(search)
    );

    return (
        <AppLayout title="Discord Users">
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Verified Discord Users</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {users.length} users recorded in PostgreSQL
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search username or ID..."
                            className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white"
                        />
                        <button
                            onClick={() => router.reload({ only: ['users'] })}
                            className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium"
                        >
                            🔄 Refresh
                        </button>
                    </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500 dark:text-gray-400">
                                <tr>
                                    <th className="px-5 py-3">Username</th>
                                    <th className="px-5 py-3">Discord User ID</th>
                                    <th className="px-5 py-3">Joined / Recorded</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={3} className="px-5 py-10 text-center text-gray-400">
                                            No users found.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((u) => (
                                        <tr key={u.user_id} className="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                                            <td className="px-5 py-3.5 font-semibold text-gray-900 dark:text-white">
                                                @{u.username}
                                            </td>
                                            <td className="px-5 py-3.5 font-mono text-xs text-gray-500 dark:text-gray-400">
                                                {u.user_id}
                                            </td>
                                            <td className="px-5 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                                                {u.joined_at ? new Date(u.joined_at).toLocaleString() : '-'}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
