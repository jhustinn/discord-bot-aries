import React from 'react';
import { Link } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

interface Props {
    stats: {
        totalUsers: number;
        totalTickets: number;
        pendingTickets: number;
        approvedTickets: number;
        rejectedTickets: number;
        totalPlayers: number;
        totalRecords: number;
        totalShips: number;
        activeWars: number;
    };
    weeklyData: { label: string; date: string; count: number }[];
    recentTickets: {
        ticket_id: string;
        user_id: string;
        in_game_name: string | null;
        player_id: string | null;
        player_name: string | null;
        player_level: number | null;
        ticket_status: string;
        created_at: string | null;
    }[];
}

export default function DashboardIndex({ stats, weeklyData, recentTickets }: Props) {
    const maxWeekly = Math.max(...weeklyData.map((d) => d.count), 1);

    const totalDecided = stats.approvedTickets + stats.rejectedTickets + stats.pendingTickets || 1;
    const approvedPct = Math.round((stats.approvedTickets / totalDecided) * 100);
    const pendingPct = Math.round((stats.pendingTickets / totalDecided) * 100);
    const rejectedPct = Math.max(0, 100 - approvedPct - pendingPct);

    const cards = [
        { label: 'Total Tickets', value: stats.totalTickets, icon: 'ðŸŽ«', color: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400', href: '/tickets' },
        { label: 'Pending Review', value: stats.pendingTickets, icon: 'â³', color: 'bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-warning-400', href: '/tickets' },
        { label: 'Approved', value: stats.approvedTickets, icon: 'âœ…', color: 'bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400', href: '/players' },
        { label: 'Verified Players', value: stats.totalPlayers, icon: 'âš“', color: 'bg-blue-light-50 text-blue-light-600 dark:bg-blue-light-500/15 dark:text-blue-light-400', href: '/players' },
        { label: 'Battle Records', value: stats.totalRecords, icon: 'ðŸ†', color: 'bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400', href: '/records' },
    ];

    return (
        <AppLayout title="Overview">
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Verification & Clan Overview</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Server-rendered directly from Laravel 13 + Inertia.js (Zero REST API calls)
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <Link
                            href="/tickets"
                            className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium transition-colors"
                        >
                            Manage Tickets
                        </Link>
                        <Link
                            href="/roles"
                            className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700"
                        >
                            RBAC & Roles
                        </Link>
                    </div>
                </div>

                {/* Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    {cards.map((c) => (
                        <Link
                            key={c.label}
                            href={c.href}
                            className="p-5 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 hover:border-brand-300 dark:hover:border-brand-700 transition-all"
                        >
                            <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl mb-3 ${c.color}`}>
                                {c.icon}
                            </div>
                            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{c.label}</p>
                            <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{c.value}</p>
                        </Link>
                    ))}
                </div>

                {/* Secondary Quick Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 flex items-center justify-between">
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Discord Users Logged</p>
                            <p className="text-xl font-bold text-gray-900 dark:text-white">{stats.totalUsers}</p>
                        </div>
                        <Link href="/users" className="text-xs font-medium text-brand-500 hover:underline">View â†’</Link>
                    </div>
                    <div className="p-4 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 flex items-center justify-between">
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Master Ships Catalog</p>
                            <p className="text-xl font-bold text-gray-900 dark:text-white">{stats.totalShips}</p>
                        </div>
                        <Link href="/ships" className="text-xs font-medium text-brand-500 hover:underline">Manage â†’</Link>
                    </div>
                    <div className="p-4 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 flex items-center justify-between">
                        <div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Scheduled / Active Wars</p>
                            <p className="text-xl font-bold text-gray-900 dark:text-white">{stats.activeWars}</p>
                        </div>
                        <Link href="/wars" className="text-xs font-medium text-brand-500 hover:underline">Open Wars â†’</Link>
                    </div>
                </div>

                {/* Charts Row */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Weekly Bar Chart */}
                    <div className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-1">
                            Weekly Ticket Submissions
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">Last 7 days activity</p>
                        <div className="flex items-end justify-between gap-3 h-48 pt-4">
                            {weeklyData.map((day) => {
                                const heightPct = Math.max(8, Math.round((day.count / maxWeekly) * 100));
                                return (
                                    <div key={day.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                            {day.count}
                                        </span>
                                        <div className="w-full max-w-[44px] bg-gray-100 dark:bg-gray-800 rounded-t-lg h-36 flex items-end overflow-hidden">
                                            <div
                                                className="w-full bg-brand-500 rounded-t-lg transition-all duration-500"
                                                style={{ height: `${heightPct}%` }}
                                            />
                                        </div>
                                        <span className="text-xs text-gray-500 dark:text-gray-400">{day.label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Status Distribution */}
                    <div className="lg:col-span-5 p-6 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 flex flex-col justify-between">
                        <div>
                            <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-1">
                                Ticket Status Breakdown
                            </h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">Approval ratio across all tickets</p>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <div className="flex justify-between text-sm mb-1">
                                    <span className="text-gray-600 dark:text-gray-300">Approved ({stats.approvedTickets})</span>
                                    <span className="font-semibold text-success-600">{approvedPct}%</span>
                                </div>
                                <div className="h-2.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                                    <div className="h-full bg-success-500 rounded-full" style={{ width: `${approvedPct}%` }} />
                                </div>
                            </div>

                            <div>
                                <div className="flex justify-between text-sm mb-1">
                                    <span className="text-gray-600 dark:text-gray-300">Pending ({stats.pendingTickets})</span>
                                    <span className="font-semibold text-warning-600">{pendingPct}%</span>
                                </div>
                                <div className="h-2.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                                    <div className="h-full bg-warning-500 rounded-full" style={{ width: `${pendingPct}%` }} />
                                </div>
                            </div>

                            <div>
                                <div className="flex justify-between text-sm mb-1">
                                    <span className="text-gray-600 dark:text-gray-300">Rejected ({stats.rejectedTickets})</span>
                                    <span className="font-semibold text-error-600">{rejectedPct}%</span>
                                </div>
                                <div className="h-2.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                                    <div className="h-full bg-error-500 rounded-full" style={{ width: `${rejectedPct}%` }} />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Recent Tickets */}
                <div className="rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="p-5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-white">Recent Verification Activity</h3>
                        <Link href="/tickets" className="text-sm font-medium text-brand-500 hover:underline">
                            View All Tickets â†’
                        </Link>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500 dark:text-gray-400">
                                <tr>
                                    <th className="px-5 py-3">In-Game Name</th>
                                    <th className="px-5 py-3">Player ID</th>
                                    <th className="px-5 py-3">Level</th>
                                    <th className="px-5 py-3">Status</th>
                                    <th className="px-5 py-3">Submitted</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {recentTickets.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-5 py-8 text-center text-gray-400">
                                            No verification tickets yet.
                                        </td>
                                    </tr>
                                ) : (
                                    recentTickets.map((t) => (
                                        <tr key={t.ticket_id} className="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                                            <td className="px-5 py-3.5 font-medium text-gray-900 dark:text-white">
                                                {t.player_name || t.in_game_name || 'N/A'}
                                            </td>
                                            <td className="px-5 py-3.5 font-mono text-xs text-gray-500 dark:text-gray-400">
                                                {t.player_id || '-'}
                                            </td>
                                            <td className="px-5 py-3.5 text-gray-700 dark:text-gray-300">
                                                {t.player_level ? `Lv. ${t.player_level}` : '-'}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <span
                                                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                                        t.ticket_status === 'APPROVED'
                                                            ? 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400'
                                                            : t.ticket_status === 'REJECTED'
                                                            ? 'bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-400'
                                                            : 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400'
                                                    }`}
                                                >
                                                    {t.ticket_status}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3.5 text-xs text-gray-500 dark:text-gray-400">
                                                {t.created_at ? new Date(t.created_at).toLocaleString() : '-'}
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
