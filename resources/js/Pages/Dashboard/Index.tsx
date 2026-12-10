import React from 'react';
import { Link, usePage } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { SharedPageProps } from '../../types';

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
    const { auth } = usePage<SharedPageProps>().props;
    const maxWeekly = Math.max(...weeklyData.map((d) => d.count), 1);

    const totalDecided = stats.approvedTickets + stats.rejectedTickets + stats.pendingTickets || 1;
    const approvedPct = Math.round((stats.approvedTickets / totalDecided) * 100);
    const pendingPct = Math.round((stats.pendingTickets / totalDecided) * 100);
    const rejectedPct = Math.max(0, 100 - approvedPct - pendingPct);

    const fmt = (n: number) => Number(n || 0).toLocaleString('id-ID');

    return (
        <AppLayout title="Dashboard">
            <div className="space-y-6">
                {/* SpotV3 Welcome Card */}
                <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">
                            Selamat datang, {auth?.user?.name || 'Admin'}!
                        </h2>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Kelola verifikasi member Discord, clan wars, battle records, dan konfigurasi bot dari satu tempat.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Link
                            href="/tickets"
                            className="px-4 py-2 bg-[#435ebe] hover:bg-[#3a51a8] text-white text-sm font-medium rounded-lg transition-colors"
                        >
                            Kelola Tickets
                        </Link>
                        <Link
                            href="/bot-monitor"
                            className="px-4 py-2 border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium rounded-lg transition-colors"
                        >
                            Bot Studio
                        </Link>
                    </div>
                </div>

                {/* SpotV3 4-Column Stat Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Link
                        href="/tickets"
                        className={`bg-white dark:bg-gray-900 rounded-lg border p-4 transition-colors ${
                            stats.pendingTickets > 0
                                ? 'border-orange-300 dark:border-orange-800 hover:border-[#435ebe]'
                                : 'border-gray-200 dark:border-gray-800 hover:border-[#435ebe]'
                        }`}
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-500 dark:text-gray-400">Menunggu Verifikasi</p>
                                <p
                                    className={`text-2xl font-bold mt-1 ${
                                        stats.pendingTickets > 0
                                            ? 'text-orange-600 dark:text-orange-400'
                                            : 'text-gray-900 dark:text-white'
                                    }`}
                                >
                                    {fmt(stats.pendingTickets)}
                                </p>
                                <p className="text-xs text-[#435ebe] mt-1">
                                    {stats.pendingTickets > 0 ? 'Review sekarang →' : 'Lihat tiket →'}
                                </p>
                            </div>
                            <div
                                className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                                    stats.pendingTickets > 0
                                        ? 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400'
                                        : 'bg-gray-100 dark:bg-gray-800 text-gray-400'
                                }`}
                            >
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            </div>
                        </div>
                    </Link>

                    <Link
                        href="/members"
                        className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-4 hover:border-[#435ebe] transition-colors"
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-500 dark:text-gray-400">Clan Members Verified</p>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                                    {fmt(stats.totalPlayers)}
                                </p>
                                <p className="text-xs text-[#435ebe] mt-1">Lihat member →</p>
                            </div>
                            <div className="w-10 h-10 bg-green-100 dark:bg-green-900/30 rounded-lg flex items-center justify-center text-green-600 dark:text-green-400">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            </div>
                        </div>
                    </Link>

                    <Link
                        href="/records"
                        className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-4 hover:border-[#435ebe] transition-colors"
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-500 dark:text-gray-400">Battle Records</p>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                                    {fmt(stats.totalRecords)}
                                </p>
                                <p className="text-xs text-[#435ebe] mt-1">Buka leaderboard →</p>
                            </div>
                            <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center text-blue-600 dark:text-blue-400">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                                </svg>
                            </div>
                        </div>
                    </Link>

                    <Link
                        href="/tickets"
                        className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-4 hover:border-[#435ebe] transition-colors"
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-500 dark:text-gray-400">Total Tickets</p>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                                    {fmt(stats.totalTickets)}
                                    <span className="text-xs font-normal text-gray-500 dark:text-gray-400 ml-1.5">
                                        ({fmt(stats.approvedTickets)} disetujui)
                                    </span>
                                </p>
                                <p className="text-xs text-[#435ebe] mt-1">Lihat semua tiket →</p>
                            </div>
                            <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg flex items-center justify-center text-[#435ebe] dark:text-blue-400">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                            </div>
                        </div>
                    </Link>
                </div>

                {/* Middle Row: 3 Cards (SpotV3 Grid) */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Quick Summary Links */}
                    <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-6">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">
                            Ringkasan Operasional
                        </h3>
                        <ul className="space-y-3">
                            <li>
                                <Link
                                    href="/discord/members"
                                    className="flex items-center justify-between rounded-lg border border-gray-200 dark:border-gray-800 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                                >
                                    <span className="text-sm text-gray-700 dark:text-gray-300">Discord Members</span>
                                    <span className="text-lg font-bold text-gray-900 dark:text-white">{fmt(stats.totalUsers)}</span>
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/ships"
                                    className="flex items-center justify-between rounded-lg border border-gray-200 dark:border-gray-800 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                                >
                                    <span className="text-sm text-gray-700 dark:text-gray-300">Master Ships</span>
                                    <span className="text-lg font-bold text-gray-900 dark:text-white">{fmt(stats.totalShips)}</span>
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/wars"
                                    className="flex items-center justify-between rounded-lg border border-gray-200 dark:border-gray-800 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                                >
                                    <span className="text-sm text-gray-700 dark:text-gray-300">Scheduled / Active Wars</span>
                                    <span className="text-lg font-bold text-gray-900 dark:text-white">{fmt(stats.activeWars)}</span>
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Weekly Ticket Submissions Bar Chart */}
                    <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-6">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-1">
                            Tiket 7 Hari Terakhir
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                            Jumlah pengajuan verifikasi per hari
                        </p>
                        <div className="flex items-end gap-2 h-40">
                            {weeklyData.map((day) => {
                                const heightPct = Math.max(8, Math.round((day.count / maxWeekly) * 100));
                                return (
                                    <div key={day.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                                        <span className="text-xs text-gray-500 dark:text-gray-400">{day.count}</span>
                                        <div
                                            className="w-full bg-[#435ebe] rounded-t transition-all duration-300"
                                            style={{ height: `${heightPct}%` }}
                                        />
                                        <span className="text-xs text-gray-400 dark:text-gray-500">{day.label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Status Distribution */}
                    <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-6 flex flex-col justify-between">
                        <div>
                            <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-1">
                                Rasio Status Verifikasi
                            </h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mb-5">
                                Distribusi persetujuan seluruh tiket
                            </p>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <div className="flex justify-between text-sm mb-1.5">
                                    <span className="text-gray-600 dark:text-gray-300">Approved ({fmt(stats.approvedTickets)})</span>
                                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">{approvedPct}%</span>
                                </div>
                                <div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${approvedPct}%` }} />
                                </div>
                            </div>

                            <div>
                                <div className="flex justify-between text-sm mb-1.5">
                                    <span className="text-gray-600 dark:text-gray-300">Pending ({fmt(stats.pendingTickets)})</span>
                                    <span className="font-semibold text-amber-600 dark:text-amber-400">{pendingPct}%</span>
                                </div>
                                <div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                                    <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pendingPct}%` }} />
                                </div>
                            </div>

                            <div>
                                <div className="flex justify-between text-sm mb-1.5">
                                    <span className="text-gray-600 dark:text-gray-300">Rejected ({fmt(stats.rejectedTickets)})</span>
                                    <span className="font-semibold text-red-600 dark:text-red-400">{rejectedPct}%</span>
                                </div>
                                <div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                                    <div className="h-full bg-red-500 rounded-full" style={{ width: `${rejectedPct}%` }} />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Recent Tickets Table (SpotV3 DataTable styling) */}
                <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="px-4 py-3.5 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                            Aktivitas Verifikasi Terbaru
                        </h3>
                        <Link href="/tickets" className="text-xs font-medium text-[#435ebe] hover:underline">
                            Lihat semua →
                        </Link>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-gray-50 dark:bg-gray-800">
                                <tr>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                                        In-Game Name
                                    </th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                                        Player ID
                                    </th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                                        Level
                                    </th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                                        Status
                                    </th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                                        Tanggal
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                                {recentTickets.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-10 text-center text-sm text-gray-400 dark:text-gray-500">
                                            Belum ada tiket verifikasi.
                                        </td>
                                    </tr>
                                ) : (
                                    recentTickets.map((t) => (
                                        <tr
                                            key={t.ticket_id}
                                            className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                                        >
                                            <td className="px-4 py-3 text-sm font-medium text-gray-900 dark:text-white">
                                                {t.player_name || t.in_game_name || 'N/A'}
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs text-gray-500 dark:text-gray-400">
                                                {t.player_id || '-'}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                                                {t.player_level ? `Lv. ${t.player_level}` : '-'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                                                        t.ticket_status === 'APPROVED'
                                                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                                            : t.ticket_status === 'REJECTED'
                                                            ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                                            : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                                                    }`}
                                                >
                                                    {t.ticket_status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                                                {t.created_at ? new Date(t.created_at).toLocaleString('id-ID') : '-'}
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
