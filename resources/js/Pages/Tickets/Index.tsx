import React, { useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import DataTable from '../../components/ui/table/DataTable';
import { useLanguage } from '../../context/LanguageContext';
import AuditLogDetailModal, { AuditLogEntry } from '../../components/tickets/AuditLogDetailModal';

interface Ticket {
    ticket_id: string;
    user_id: string;
    in_game_name: string | null;
    player_id: string | null;
    player_name: string | null;
    player_level: number | null;
    extracted_text: string | null;
    permanent_image_url: string | null;
    ticket_status: string;
    logs_count?: number;
    created_at: string | null;
    updated_at?: string | null;
}

interface HookLogEntry {
    id: string;
    hook_id: string;
    hook_name: string;
    event_type: string;
    action_type: string;
    status: string;
    http_status?: number | null;
    target?: string | null;
    summary?: string | null;
    payload?: Record<string, any>;
    duration_ms?: number | null;
    created_at: string | null;
}

interface LogStats {
    total_logs: number;
    today_logs: number;
    success_logs: number;
    failed_logs: number;
    warning_logs: number;
    categories: Record<string, number>;
}

interface Props {
    tickets: Ticket[];
    auditLogs?: AuditLogEntry[];
    hookLogs?: HookLogEntry[];
    logStats?: LogStats;
    initialTab?: 'tickets' | 'logs' | 'hooks';
    canManageLogs?: boolean;
}

const LOG_CATEGORIES = [
    'ALL',
    'TICKETS',
    'MODERATION',
    'DISCORD',
    'ROLES',
    'USERS',
    'BOT',
    'CLAN',
    'AUTH',
    'SYSTEM',
];

function previewShort(val: string | null): string {
    if (!val) return '';
    const single = val.replace(/\s+/g, ' ').trim();
    return single.length > 36 ? `${single.slice(0, 36)}…` : single;
}

export default function TicketsIndex({
    tickets,
    auditLogs = [],
    hookLogs = [],
    logStats,
    initialTab = 'tickets',
    canManageLogs = false,
}: Props) {
    const { tr, locale } = useLanguage();
    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';

    const [activeTab, setActiveTab] = useState<'tickets' | 'logs' | 'hooks'>(initialTab);
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [search, setSearch] = useState('');
    const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
    const [actionNote, setActionNote] = useState('');
    const [zoomImage, setZoomImage] = useState<string | null>(null);

    // Audit Log filter state
    const [logCategory, setLogCategory] = useState<string>('ALL');
    const [logStatus, setLogStatus] = useState<string>('ALL');
    const [logSource, setLogSource] = useState<string>('ALL');
    const [logDateFrom, setLogDateFrom] = useState('');
    const [logDateTo, setLogDateTo] = useState('');
    const [logSearch, setLogSearch] = useState('');
    const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);
    const [selectedHookLog, setSelectedHookLog] = useState<HookLogEntry | null>(null);

    const filteredTickets = useMemo(() => {
        return tickets.filter((t) => {
            if (statusFilter !== 'ALL' && t.ticket_status !== statusFilter) return false;
            if (search.trim()) {
                const q = search.toLowerCase();
                return (
                    (t.in_game_name || '').toLowerCase().includes(q) ||
                    (t.player_name || '').toLowerCase().includes(q) ||
                    (t.player_id || '').toLowerCase().includes(q) ||
                    t.user_id.includes(q) ||
                    t.ticket_id.toLowerCase().includes(q)
                );
            }
            return true;
        });
    }, [tickets, statusFilter, search]);

    const filteredLogs = useMemo(() => {
        return auditLogs.filter((l) => {
            if (logCategory !== 'ALL' && l.action_category !== logCategory) return false;
            if (logStatus !== 'ALL' && l.status !== logStatus) return false;
            if (logSource !== 'ALL' && l.source !== logSource) return false;
            if (logDateFrom && l.created_at && l.created_at.slice(0, 10) < logDateFrom) return false;
            if (logDateTo && l.created_at && l.created_at.slice(0, 10) > logDateTo) return false;
            if (logSearch.trim()) {
                const q = logSearch.toLowerCase();
                const blob = `${l.action} ${l.action_category} ${l.username} ${l.user_id} ${l.target_name || ''} ${l.target_id || ''} ${l.ip_address || ''} ${l.old_value || ''} ${l.new_value || ''} ${JSON.stringify(l.details || {})}`.toLowerCase();
                return blob.includes(q);
            }
            return true;
        });
    }, [auditLogs, logCategory, logStatus, logSource, logDateFrom, logDateTo, logSearch]);

    const ticketTimelineLogs = useMemo(() => {
        if (!selectedTicket) return [];
        const tid = selectedTicket.ticket_id;
        return auditLogs.filter(
            (l) =>
                l.target_id === tid ||
                String(l.details?.ticket_id || '') === tid ||
                String(l.details?.ticketId || '') === tid
        );
    }, [selectedTicket, auditLogs]);

    const pendingCount = useMemo(
        () => tickets.filter((t) => t.ticket_status === 'PENDING').length,
        [tickets]
    );

    const computedStats = logStats ?? {
        total_logs: auditLogs.length,
        today_logs: auditLogs.filter((l) => l.created_at?.slice(0, 10) === new Date().toISOString().slice(0, 10)).length,
        success_logs: auditLogs.filter((l) => l.status === 'success').length,
        failed_logs: auditLogs.filter((l) => l.status === 'failed').length,
        warning_logs: auditLogs.filter((l) => l.status === 'warning').length,
        categories: {},
    };

    const successRate =
        computedStats.total_logs > 0
            ? Math.round((computedStats.success_logs / computedStats.total_logs) * 100)
            : 100;

    const handleStatus = (ticketId: string, status: string, note?: string) => {
        router.patch(
            `/tickets/${ticketId}/status`,
            { status, ...(note && note.trim() ? { note: note.trim() } : {}) },
            {
                preserveScroll: true,
                onSuccess: () => setActionNote(''),
            }
        );
    };

    const handleArchive = (ticketId: string, deleteChannel: boolean) => {
        const msg = deleteChannel
            ? tr('Arsipkan transkrip dan HAPUS channel tiket Discord?', 'Archive transcript and DELETE the Discord ticket channel?')
            : tr('Arsipkan transkrip dan KUNCI channel tiket Discord?', 'Archive transcript and LOCK the Discord ticket channel?');
        if (!confirm(msg)) return;
        router.post(`/tickets/${ticketId}/archive`, { delete_channel: deleteChannel }, { preserveScroll: true });
    };

    const handleDelete = (ticketId: string) => {
        if (!confirm(tr('Hapus permanen data tiket verifikasi ini?', 'Permanently delete this verification ticket record?'))) return;
        router.delete(`/tickets/${ticketId}`, {
            preserveScroll: true,
            onSuccess: () => {
                if (selectedTicket?.ticket_id === ticketId) setSelectedTicket(null);
            },
        });
    };

    const handleDeleteLog = (logId: string) => {
        if (!confirm(tr('Hapus entri audit log ini?', 'Delete this audit log entry?'))) return;
        router.delete(`/tickets/logs/${logId}`, { preserveScroll: true });
    };

    const handleClearLogs = () => {
        const targetLabel = logCategory === 'ALL' ? tr('SELURUH audit log', 'ALL audit logs') : `log kategori ${logCategory}`;
        if (!confirm(tr(`Hapus ${targetLabel}?`, `Clear ${targetLabel}?`))) return;
        router.delete('/tickets/logs/clear', {
            data: { category: logCategory },
            preserveScroll: true,
        });
    };

    const resetLogFilters = () => {
        setLogCategory('ALL');
        setLogStatus('ALL');
        setLogSource('ALL');
        setLogDateFrom('');
        setLogDateTo('');
        setLogSearch('');
    };

    const exportTicketsCsv = () => {
        const headers = ['Ticket ID', 'Discord User ID', 'IGN', 'Player ID', 'Player Name', 'Level', 'Status', 'Created At'];
        const rows = filteredTickets.map((t) => [
            t.ticket_id,
            t.user_id,
            t.in_game_name || '',
            t.player_id || '',
            t.player_name || '',
            t.player_level ?? '',
            t.ticket_status,
            t.created_at || '',
        ]);
        const csv = [headers, ...rows]
            .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
            .join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `aries-tickets-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const exportLogsCsv = () => {
        const headers = [
            'Log ID',
            'Timestamp',
            'Category',
            'Action',
            'Status',
            'Source',
            'Actor Name',
            'Actor ID',
            'IP Address',
            'Target Type',
            'Target ID',
            'Target Name',
            'Old Value',
            'New Value',
            'Details JSON',
        ];
        const rows = filteredLogs.map((l) => [
            l.id,
            l.created_at || '',
            l.action_category,
            l.action,
            l.status,
            l.source,
            l.username,
            l.user_id,
            l.ip_address || '',
            l.target_type || '',
            l.target_id || '',
            l.target_name || '',
            l.old_value || '',
            l.new_value || '',
            JSON.stringify(l.details || {}),
        ]);
        const csv = [headers, ...rows]
            .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
            .join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `aries-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const exportLogsJson = () => {
        const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `aries-audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const statuses = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CLOSED'];

    return (
        <AppLayout title={tr('Tiket & Log', 'Tickets & Logs')}>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                            {tr('Tiket Verifikasi & Log Aktivitas', 'Verification Tickets & Detailed Audit Logs')}
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {tr(
                                'Tinjau pengajuan OCR, lacak seluruh histori aksi web & bot Discord secara detail (Before → After, IP, Actor, Payload JSON).',
                                'Review OCR submissions and inspect full detailed web & Discord bot activity logs (Before → After, IP, Actor, JSON Payload).'
                            )}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {activeTab === 'tickets' && (
                            <button
                                type="button"
                                onClick={exportTicketsCsv}
                                className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                            >
                                📥 {tr('Ekspor CSV Tiket', 'Export Tickets CSV')}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => router.reload({ only: ['tickets', 'auditLogs', 'hookLogs', 'logStats'] })}
                            className="px-4 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold shadow-sm"
                        >
                            🔄 {tr('Muat Ulang', 'Refresh')}
                        </button>
                    </div>
                </div>

                {/* 4 KPI Summary Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                            🎫 {tr('Total Tiket Verifikasi', 'Total Tickets')}
                        </p>
                        <div className="flex items-end justify-between mt-1.5">
                            <p className="text-2xl font-bold text-gray-900 dark:text-white">{tickets.length}</p>
                            {pendingCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/35 dark:text-amber-300 text-[11px] font-bold">
                                    {pendingCount} Pending
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                            📜 {tr('Total Audit Log', 'Total Audit Logs')}
                        </p>
                        <div className="flex items-end justify-between mt-1.5">
                            <p className="text-2xl font-bold text-[#435ebe] dark:text-indigo-400">{computedStats.total_logs}</p>
                            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                                {computedStats.today_logs} {tr('hari ini', 'today')}
                            </span>
                        </div>
                    </div>

                    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                            ✅ {tr('Aksi Berhasil', 'Successful Actions')}
                        </p>
                        <div className="flex items-end justify-between mt-1.5">
                            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{computedStats.success_logs}</p>
                            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">{successRate}%</span>
                        </div>
                    </div>

                    <div className="p-4 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                            ⚠️ {tr('Gagal / Peringatan', 'Failed / Warnings')}
                        </p>
                        <div className="flex items-end justify-between mt-1.5">
                            <p
                                className={`text-2xl font-bold ${
                                    computedStats.failed_logs > 0
                                        ? 'text-red-600 dark:text-red-400'
                                        : 'text-gray-900 dark:text-white'
                                }`}
                            >
                                {computedStats.failed_logs + computedStats.warning_logs}
                            </p>
                            <span className="text-[11px] text-gray-500">
                                {computedStats.failed_logs} fail • {computedStats.warning_logs} warn
                            </span>
                        </div>
                    </div>
                </div>

                {/* Main 3-Tab Switcher */}
                <div className="inline-flex flex-wrap gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
                    <button
                        type="button"
                        onClick={() => setActiveTab('tickets')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            activeTab === 'tickets'
                                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                        }`}
                    >
                        🎫 {tr('Tiket Verifikasi', 'Verification Tickets')} ({tickets.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('logs')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            activeTab === 'logs'
                                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                        }`}
                    >
                        📜 {tr('Audit & Activity Log', 'Audit & Activity Logs')} ({auditLogs.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('hooks')}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            activeTab === 'hooks'
                                ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                        }`}
                    >
                        ⚡ {tr('Log Event Hook & Webhook', 'Event Hook & Webhook Logs')} ({hookLogs.length})
                    </button>
                </div>

                {/* ════════════ TAB 1: VERIFICATION TICKETS ════════════ */}
                {activeTab === 'tickets' && (
                    <div className="space-y-4">
                        <div className="flex flex-wrap gap-1.5">
                            {statuses.map((st) => (
                                <button
                                    key={st}
                                    type="button"
                                    onClick={() => setStatusFilter(st)}
                                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                        statusFilter === st
                                            ? 'bg-[#435ebe] text-white'
                                            : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
                                    }`}
                                >
                                    {st === 'ALL' ? tr('SEMUA', 'ALL') : st} (
                                    {st === 'ALL' ? tickets.length : tickets.filter((t) => t.ticket_status === st).length})
                                </button>
                            ))}
                        </div>

                        <DataTable
                            data={filteredTickets}
                            rowKey={(t) => t.ticket_id}
                            defaultPerPage={10}
                            perPageOptions={[10, 25, 50, 100]}
                            searchValue={search}
                            onSearchChange={setSearch}
                            searchPlaceholder={tr('Cari IGN, Player ID, Discord ID, Ticket ID...', 'Search IGN, Player ID, Discord ID, Ticket ID...')}
                            searchableText={(t) =>
                                `${t.player_name || ''} ${t.in_game_name || ''} ${t.player_id || ''} ${t.user_id} ${t.ticket_id} ${t.ticket_status}`
                            }
                            emptyMessage={tr('Tidak ada tiket yang cocok.', 'No matching tickets found.')}
                            columns={[
                                {
                                    key: 'proof',
                                    header: tr('Tangkapan Layar', 'Screenshot'),
                                    render: (t) =>
                                        t.permanent_image_url ? (
                                            <img
                                                src={t.permanent_image_url}
                                                alt="Proof"
                                                loading="lazy"
                                                onClick={() => setZoomImage(t.permanent_image_url)}
                                                className="w-16 h-11 object-cover rounded-lg border border-gray-200 dark:border-gray-700 cursor-zoom-in hover:opacity-80"
                                            />
                                        ) : (
                                            <span className="text-xs text-gray-400">{tr('Tidak ada gambar', 'No image')}</span>
                                        ),
                                },
                                {
                                    key: 'player_name',
                                    header: tr('Player / IGN', 'Player / IGN'),
                                    sortable: true,
                                    sortValue: (t) => (t.player_name || t.in_game_name || '').toLowerCase(),
                                    render: (t) => (
                                        <div>
                                            <p className="font-semibold text-gray-900 dark:text-white">
                                                {t.player_name || t.in_game_name || 'N/A'}
                                            </p>
                                            <p className="font-mono text-xs text-gray-400">UID: {t.user_id}</p>
                                        </div>
                                    ),
                                },
                                {
                                    key: 'ocr',
                                    header: tr('Data OCR', 'OCR Data'),
                                    sortable: true,
                                    sortValue: (t) => t.player_level ?? 0,
                                    render: (t) => (
                                        <div>
                                            <p className="font-mono text-xs text-gray-700 dark:text-gray-300">
                                                ID: {t.player_id || '-'}
                                            </p>
                                            <p className="text-xs text-gray-500">Level: {t.player_level ?? '-'}</p>
                                        </div>
                                    ),
                                },
                                {
                                    key: 'ticket_status',
                                    header: 'Status',
                                    sortable: true,
                                    render: (t) => (
                                        <div className="space-y-1">
                                            <span
                                                className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${
                                                    t.ticket_status === 'APPROVED'
                                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/35 dark:text-emerald-400'
                                                        : t.ticket_status === 'REJECTED'
                                                        ? 'bg-red-100 text-red-700 dark:bg-red-900/35 dark:text-red-400'
                                                        : t.ticket_status === 'CLOSED'
                                                        ? 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                                                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/35 dark:text-amber-300'
                                                }`}
                                            >
                                                {t.ticket_status}
                                            </span>
                                            {(t.logs_count ?? 0) > 0 && (
                                                <p className="text-[10px] font-semibold text-[#435ebe] dark:text-indigo-400">
                                                    📜 {t.logs_count} {tr('log', 'logs')}
                                                </p>
                                            )}
                                        </div>
                                    ),
                                },
                                {
                                    key: 'created_at',
                                    header: tr('Dikirim', 'Submitted'),
                                    sortable: true,
                                    render: (t) => (
                                        <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                                            {t.created_at ? new Date(t.created_at).toLocaleString(fmtLocale) : '-'}
                                        </span>
                                    ),
                                },
                                {
                                    key: 'actions',
                                    header: tr('Aksi', 'Actions'),
                                    align: 'right',
                                    render: (t) => (
                                        <div className="flex flex-wrap justify-end gap-1.5">
                                            {t.ticket_status !== 'APPROVED' && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleStatus(t.ticket_id, 'APPROVED')}
                                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                                                >
                                                    {tr('Setujui', 'Approve')}
                                                </button>
                                            )}
                                            {t.ticket_status !== 'REJECTED' && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleStatus(t.ticket_id, 'REJECTED')}
                                                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-medium"
                                                >
                                                    {tr('Tolak', 'Reject')}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedTicket(t);
                                                    setActionNote('');
                                                }}
                                                className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                                            >
                                                {tr('Detail & Log', 'Details & Log')}
                                            </button>
                                            <Link
                                                href={`/transcript/${t.ticket_id}`}
                                                className="px-2.5 py-1 rounded-lg bg-[#435ebe]/10 text-[#435ebe] dark:text-indigo-300 text-xs font-medium"
                                            >
                                                {tr('Transkrip', 'Transcript')}
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(t.ticket_id)}
                                                className="px-2 py-1 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs"
                                                title={tr('Hapus', 'Delete')}
                                            >
                                                🗑️
                                            </button>
                                        </div>
                                    ),
                                },
                            ]}
                        />
                    </div>
                )}

                {/* ════════════ TAB 2: DETAILED AUDIT & ACTIVITY LOGS ════════════ */}
                {activeTab === 'logs' && (
                    <div className="space-y-4">
                        {/* Category Filter Chips */}
                        <div className="flex flex-wrap gap-1.5">
                            {LOG_CATEGORIES.map((cat) => {
                                const count =
                                    cat === 'ALL' ? auditLogs.length : computedStats.categories?.[cat] ?? 0;
                                const active = logCategory === cat;
                                return (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => setLogCategory(cat)}
                                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                                            active
                                                ? 'bg-[#435ebe] text-white shadow-2xs'
                                                : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
                                        }`}
                                    >
                                        {cat === 'ALL' ? tr('SEMUA', 'ALL') : cat} ({count})
                                    </button>
                                );
                            })}
                        </div>

                        {/* Advanced Filter Bar */}
                        <div className="p-3.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex flex-wrap items-end gap-3">
                            <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                                    Status
                                </label>
                                <select
                                    value={logStatus}
                                    onChange={(e) => setLogStatus(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                >
                                    <option value="ALL">{tr('Semua Status', 'All Status')}</option>
                                    <option value="success">Success</option>
                                    <option value="warning">Warning</option>
                                    <option value="failed">Failed</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                                    {tr('Sumber', 'Source')}
                                </label>
                                <select
                                    value={logSource}
                                    onChange={(e) => setLogSource(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                >
                                    <option value="ALL">{tr('Semua Sumber', 'All Sources')}</option>
                                    <option value="web_panel">🌐 Web Panel</option>
                                    <option value="discord_bot">🤖 Discord Bot</option>
                                    <option value="system">⚙️ System</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                                    {tr('Dari Tanggal', 'From Date')}
                                </label>
                                <input
                                    type="date"
                                    value={logDateFrom}
                                    onChange={(e) => setLogDateFrom(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                                    {tr('Sampai Tanggal', 'To Date')}
                                </label>
                                <input
                                    type="date"
                                    value={logDateTo}
                                    onChange={(e) => setLogDateTo(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white"
                                />
                            </div>

                            <button
                                type="button"
                                onClick={resetLogFilters}
                                className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                            >
                                ↺ {tr('Reset Filter', 'Reset')}
                            </button>

                            <div className="ml-auto flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={exportLogsCsv}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                >
                                    📥 CSV
                                </button>
                                <button
                                    type="button"
                                    onClick={exportLogsJson}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
                                >
                                    🧾 JSON
                                </button>
                                {canManageLogs && auditLogs.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleClearLogs}
                                        className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs font-semibold"
                                    >
                                        🗑️ {tr('Bersihkan Log', 'Clear Logs')}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Detailed Audit Logs DataTable */}
                        <DataTable
                            data={filteredLogs}
                            rowKey={(l) => l.id}
                            defaultPerPage={25}
                            perPageOptions={[15, 25, 50, 100]}
                            searchValue={logSearch}
                            onSearchChange={setLogSearch}
                            searchPlaceholder={tr(
                                'Cari aksi, aktor, IP, target ID, atau isi payload JSON...',
                                'Search action, actor, IP, target ID, or JSON payload...'
                            )}
                            searchableText={(l) =>
                                `${l.action} ${l.action_category} ${l.username} ${l.user_id} ${l.target_name || ''} ${l.target_id || ''} ${l.ip_address || ''} ${l.old_value || ''} ${l.new_value || ''}`
                            }
                            emptyMessage={tr(
                                'Belum ada audit log yang cocok dengan filter.',
                                'No audit logs match the current filters.'
                            )}
                            columns={[
                                {
                                    key: 'created_at',
                                    header: tr('Waktu', 'Time'),
                                    sortable: true,
                                    render: (l) => (
                                        <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap font-mono">
                                            {l.created_at
                                                ? new Date(l.created_at).toLocaleString(fmtLocale, {
                                                      day: '2-digit',
                                                      month: '2-digit',
                                                      year: '2-digit',
                                                      hour: '2-digit',
                                                      minute: '2-digit',
                                                      second: '2-digit',
                                                  })
                                                : '-'}
                                        </span>
                                    ),
                                },
                                {
                                    key: 'action',
                                    header: tr('Kategori & Aksi', 'Category & Action'),
                                    sortable: true,
                                    render: (l) => (
                                        <div className="space-y-0.5">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="px-1.5 py-0.5 rounded bg-[#435ebe]/12 text-[#435ebe] dark:text-indigo-300 text-[10px] font-bold uppercase">
                                                    {l.action_category}
                                                </span>
                                                <span className="text-[10px] font-semibold text-gray-400">
                                                    {l.source === 'discord_bot'
                                                        ? '🤖 BOT'
                                                        : l.source === 'system'
                                                        ? '⚙️ SYS'
                                                        : '🌐 WEB'}
                                                </span>
                                            </div>
                                            <p className="text-xs font-mono font-bold text-gray-900 dark:text-white">
                                                {l.action}
                                            </p>
                                        </div>
                                    ),
                                },
                                {
                                    key: 'username',
                                    header: tr('Aktor & IP', 'Actor & IP'),
                                    sortable: true,
                                    render: (l) => (
                                        <div>
                                            <p className="text-xs font-semibold text-gray-900 dark:text-white">{l.username}</p>
                                            <p className="text-[11px] font-mono text-gray-400">
                                                {l.ip_address || l.user_id}
                                            </p>
                                        </div>
                                    ),
                                },
                                {
                                    key: 'target_name',
                                    header: 'Target',
                                    render: (l) => (
                                        <div className="max-w-[180px]">
                                            <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">
                                                {l.target_name || l.target_id || '—'}
                                            </p>
                                            {l.target_type && (
                                                <p className="text-[10px] font-mono text-gray-400 uppercase truncate">
                                                    {l.target_type}
                                                    {l.target_id ? ` • ${l.target_id.slice(0, 12)}` : ''}
                                                </p>
                                            )}
                                        </div>
                                    ),
                                },
                                {
                                    key: 'diff',
                                    header: tr('Perubahan', 'Changes'),
                                    render: (l) =>
                                        l.old_value || l.new_value ? (
                                            <div className="flex items-center gap-1 text-[11px] font-mono max-w-[240px] flex-wrap">
                                                {l.old_value && (
                                                    <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 truncate max-w-[110px]">
                                                        {previewShort(l.old_value)}
                                                    </span>
                                                )}
                                                {l.old_value && l.new_value && <span className="text-gray-400">→</span>}
                                                {l.new_value && (
                                                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 truncate max-w-[110px]">
                                                        {previewShort(l.new_value)}
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <span className="text-[11px] text-gray-400">—</span>
                                        ),
                                },
                                {
                                    key: 'status',
                                    header: 'Status',
                                    sortable: true,
                                    render: (l) => (
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                l.status === 'failed'
                                                    ? 'bg-red-100 text-red-700 dark:bg-red-900/35 dark:text-red-300'
                                                    : l.status === 'warning'
                                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/35 dark:text-amber-300'
                                                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/35 dark:text-emerald-300'
                                            }`}
                                        >
                                            {l.status}
                                        </span>
                                    ),
                                },
                                {
                                    key: 'detail',
                                    header: tr('Detail', 'Inspect'),
                                    align: 'right',
                                    render: (l) => (
                                        <button
                                            type="button"
                                            onClick={() => setSelectedLog(l)}
                                            className="px-2.5 py-1 rounded-lg bg-[#435ebe]/10 hover:bg-[#435ebe] text-[#435ebe] hover:text-white dark:text-indigo-300 text-xs font-semibold transition-colors whitespace-nowrap"
                                        >
                                            🔍 {tr('Detail', 'Detail')}
                                        </button>
                                    ),
                                },
                            ]}
                        />
                    </div>
                )}

                {/* ════════════ TAB 3: EVENT HOOK & WEBHOOK LOGS ════════════ */}
                {activeTab === 'hooks' && (
                    <DataTable
                        data={hookLogs}
                        rowKey={(hl) => hl.id}
                        defaultPerPage={20}
                        perPageOptions={[15, 25, 50]}
                        searchPlaceholder={tr('Cari nama hook, event, target, atau ringkasan...', 'Search hook name, event, target, or summary...')}
                        searchableText={(hl) =>
                            `${hl.hook_name} ${hl.event_type} ${hl.action_type} ${hl.target || ''} ${hl.summary || ''} ${hl.status}`
                        }
                        emptyMessage={tr('Belum ada log eksekusi Event Hook / Webhook.', 'No Event Hook / Webhook logs yet.')}
                        toolbarRight={
                            <Link
                                href="/discord/hooks"
                                className="px-3 py-1.5 rounded-lg bg-[#435ebe]/10 text-[#435ebe] dark:text-indigo-300 text-xs font-semibold hover:bg-[#435ebe]/20"
                            >
                                ⚡ {tr('Buka Event Hooks Studio →', 'Open Event Hooks Studio →')}
                            </Link>
                        }
                        columns={[
                            {
                                key: 'created_at',
                                header: tr('Waktu', 'Time'),
                                sortable: true,
                                render: (hl) => (
                                    <span className="text-xs font-mono text-gray-500 whitespace-nowrap">
                                        {hl.created_at ? new Date(hl.created_at).toLocaleString(fmtLocale) : '-'}
                                    </span>
                                ),
                            },
                            {
                                key: 'hook_name',
                                header: 'Hook / Event → Action',
                                render: (hl) => (
                                    <div>
                                        <p className="text-xs font-bold text-gray-900 dark:text-white">{hl.hook_name}</p>
                                        <p className="text-[11px] font-mono text-gray-400">
                                            {hl.event_type} → {hl.action_type}
                                        </p>
                                    </div>
                                ),
                            },
                            {
                                key: 'status',
                                header: 'Status',
                                sortable: true,
                                render: (hl) => (
                                    <div className="flex items-center gap-1.5">
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                hl.status === 'success'
                                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/35 dark:text-emerald-400'
                                                    : 'bg-red-100 text-red-700 dark:bg-red-900/35 dark:text-red-400'
                                            }`}
                                        >
                                            {hl.status}
                                        </span>
                                        {hl.http_status && (
                                            <span className="text-[10px] font-mono text-gray-500">HTTP {hl.http_status}</span>
                                        )}
                                    </div>
                                ),
                            },
                            {
                                key: 'summary',
                                header: tr('Ringkasan & Target', 'Summary & Target'),
                                render: (hl) => (
                                    <div className="max-w-md">
                                        <p className="text-xs text-gray-800 dark:text-gray-200 break-words">{hl.summary}</p>
                                        {hl.target && (
                                            <p className="text-[11px] font-mono text-gray-400 truncate">{hl.target}</p>
                                        )}
                                    </div>
                                ),
                            },
                            {
                                key: 'duration_ms',
                                header: tr('Durasi', 'Latency'),
                                align: 'right',
                                render: (hl) => (
                                    <div className="flex items-center justify-end gap-2">
                                        <span className="font-mono text-xs text-gray-500">
                                            {hl.duration_ms !== null && hl.duration_ms !== undefined ? `${hl.duration_ms}ms` : '—'}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedHookLog(hl)}
                                            className="px-2 py-1 rounded bg-gray-100 dark:bg-gray-800 text-[11px] font-semibold hover:bg-[#435ebe] hover:text-white transition-colors"
                                        >
                                            JSON
                                        </button>
                                    </div>
                                ),
                            },
                        ]}
                    />
                )}
            </div>

            {/* ════════════ TICKET DETAILS MODAL + FULL LOG TIMELINE ════════════ */}
            {selectedTicket && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
                    onClick={() => setSelectedTicket(null)}
                >
                    <div
                        className="w-full max-w-3xl rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-5 max-h-[92vh] overflow-y-auto shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                    {tr('Detail Tiket', 'Ticket Details')} — {selectedTicket.player_name || selectedTicket.in_game_name}
                                </h3>
                                <p className="text-[11px] font-mono text-gray-400">ID: {selectedTicket.ticket_id}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedTicket(null)}
                                className="text-gray-400 hover:text-gray-700 dark:hover:text-white"
                            >
                                ✕
                            </button>
                        </div>

                        {selectedTicket.permanent_image_url && (
                            <img
                                src={selectedTicket.permanent_image_url}
                                alt="Screenshot"
                                onClick={() => setZoomImage(selectedTicket.permanent_image_url)}
                                className="w-full max-h-72 object-contain rounded-xl bg-gray-950 border border-gray-800 cursor-zoom-in"
                            />
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                                <p className="text-[11px] text-gray-500">Discord User ID</p>
                                <p className="font-mono text-xs font-semibold text-gray-900 dark:text-white break-all">
                                    {selectedTicket.user_id}
                                </p>
                            </div>
                            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                                <p className="text-[11px] text-gray-500">Player ID / Level</p>
                                <p className="font-mono text-xs font-semibold text-gray-900 dark:text-white">
                                    {selectedTicket.player_id || '-'} • Lv. {selectedTicket.player_level ?? '-'}
                                </p>
                            </div>
                            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                                <p className="text-[11px] text-gray-500">Status</p>
                                <p className="text-xs font-bold text-gray-900 dark:text-white">{selectedTicket.ticket_status}</p>
                            </div>
                        </div>

                        {/* Optional Admin Decision Note */}
                        <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 space-y-2">
                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-200">
                                📝 {tr('Catatan Admin (tersimpan di Audit Log saat Setujui/Tolak)', 'Admin Note (saved to Audit Log on Approve/Reject)')}
                            </label>
                            <div className="flex flex-wrap gap-2">
                                <input
                                    type="text"
                                    value={actionNote}
                                    onChange={(e) => setActionNote(e.target.value)}
                                    placeholder={tr('Contoh: Screenshot valid / Level belum cukup...', 'e.g. Verified screenshot / Level too low...')}
                                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
                                />
                                <button
                                    type="button"
                                    onClick={() => handleStatus(selectedTicket.ticket_id, 'APPROVED', actionNote)}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                                >
                                    ✓ {tr('Setujui', 'Approve')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleStatus(selectedTicket.ticket_id, 'REJECTED', actionNote)}
                                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
                                >
                                    ✕ {tr('Tolak', 'Reject')}
                                </button>
                            </div>
                        </div>

                        {selectedTicket.extracted_text && (
                            <div>
                                <p className="text-xs font-semibold text-gray-500 mb-1">
                                    {tr('Teks Hasil Ekstraksi OCR / Transkrip', 'Extracted OCR / Transcript Text')}
                                </p>
                                <pre className="p-3 rounded-xl bg-gray-950 text-gray-200 text-xs overflow-x-auto max-h-40 whitespace-pre-wrap">
                                    {selectedTicket.extracted_text}
                                </pre>
                            </div>
                        )}

                        {/* Per-Ticket Audit Log Timeline */}
                        <div className="space-y-2.5 pt-2 border-t border-gray-100 dark:border-gray-800">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-bold text-gray-900 dark:text-white">
                                    📜 {tr('Timeline Log Tiket Ini', 'Ticket Audit Log Timeline')} ({ticketTimelineLogs.length})
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLogSearch(selectedTicket.ticket_id);
                                        setActiveTab('logs');
                                        setSelectedTicket(null);
                                    }}
                                    className="text-[11px] font-semibold text-[#435ebe] hover:underline"
                                >
                                    {tr('Lihat di Tab Audit Log →', 'Open in Audit Log Tab →')}
                                </button>
                            </div>

                            {ticketTimelineLogs.length === 0 ? (
                                <p className="text-xs text-gray-400 italic py-2">
                                    {tr(
                                        'Belum ada histori log tercatat untuk tiket ini (aksi selanjutnya akan tercatat otomatis).',
                                        'No audit log entries recorded for this ticket yet (future actions will be recorded automatically).'
                                    )}
                                </p>
                            ) : (
                                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                    {ticketTimelineLogs.map((entry) => (
                                        <div
                                            key={entry.id}
                                            className="p-2.5 rounded-lg bg-gray-50 dark:bg-gray-800/80 border border-gray-200/80 dark:border-gray-700 flex items-center justify-between gap-3"
                                        >
                                            <div className="min-w-0 space-y-0.5">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="font-mono text-[11px] font-bold text-gray-900 dark:text-white">
                                                        {entry.action}
                                                    </span>
                                                    {entry.old_value && entry.new_value && (
                                                        <span className="text-[10px] font-mono text-gray-500">
                                                            {previewShort(entry.old_value)} → {previewShort(entry.new_value)}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-gray-500">
                                                    {entry.username} •{' '}
                                                    {entry.created_at ? new Date(entry.created_at).toLocaleString(fmtLocale) : '-'}
                                                    {entry.details?.note ? ` • “${entry.details.note}”` : ''}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedLog(entry)}
                                                className="px-2.5 py-1 rounded bg-[#435ebe]/10 text-[#435ebe] dark:text-indigo-300 text-[11px] font-semibold shrink-0"
                                            >
                                                Detail
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleArchive(selectedTicket.ticket_id, false)}
                                    className="px-3 py-2 rounded-lg bg-gray-700 hover:bg-gray-800 text-white text-xs font-medium"
                                >
                                    🔒 {tr('Arsipkan & Kunci Channel', 'Archive & Lock Channel')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleArchive(selectedTicket.ticket_id, true)}
                                    className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium"
                                >
                                    🗑️ {tr('Arsipkan & Hapus Channel', 'Archive & Delete Channel')}
                                </button>
                            </div>
                            <a
                                href={`/transcript/${selectedTicket.ticket_id}/raw`}
                                className="px-3 py-2 rounded-lg bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-medium"
                            >
                                📥 {tr('Unduh .TXT', 'Download .TXT')}
                            </a>
                        </div>
                    </div>
                </div>
            )}

            {/* Audit Log Full Inspector Modal */}
            <AuditLogDetailModal
                log={selectedLog}
                canManageLogs={canManageLogs}
                onClose={() => setSelectedLog(null)}
                onFilterByTarget={(tid) => {
                    setLogSearch(tid);
                    setActiveTab('logs');
                }}
                onDeleteLog={handleDeleteLog}
            />

            {/* Hook Log Payload Modal */}
            {selectedHookLog && (
                <div
                    className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4"
                    onClick={() => setSelectedHookLog(null)}
                >
                    <div
                        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0f172a] border border-gray-200 dark:border-slate-800 p-5 space-y-3 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                                    ⚡ {selectedHookLog.hook_name}
                                </h3>
                                <p className="text-[11px] font-mono text-gray-400">
                                    {selectedHookLog.event_type} → {selectedHookLog.action_type}
                                </p>
                            </div>
                            <button type="button" onClick={() => setSelectedHookLog(null)} className="text-gray-400">
                                ✕
                            </button>
                        </div>
                        <pre className="p-4 rounded-xl bg-slate-950 text-sky-300 text-xs font-mono overflow-x-auto max-h-96">
                            {JSON.stringify(selectedHookLog, null, 2)}
                        </pre>
                    </div>
                </div>
            )}

            {/* Image Zoom Lightbox */}
            {zoomImage && (
                <div
                    className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 p-4"
                    onClick={() => setZoomImage(null)}
                >
                    <img src={zoomImage} alt="Zoomed" className="max-w-full max-h-[90vh] rounded-lg shadow-2xl" />
                </div>
            )}
        </AppLayout>
    );
}
