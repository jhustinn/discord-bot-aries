import React, { useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';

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
    created_at: string | null;
}

export default function TicketsIndex({ tickets }: { tickets: Ticket[] }) {
    const [statusFilter, setStatusFilter] = useState<string>('ALL');
    const [search, setSearch] = useState('');
    const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
    const [zoomImage, setZoomImage] = useState<string | null>(null);

    const filtered = useMemo(() => {
        return tickets.filter((t) => {
            if (statusFilter !== 'ALL' && t.ticket_status !== statusFilter) return false;
            if (search.trim()) {
                const q = search.toLowerCase();
                return (
                    (t.in_game_name || '').toLowerCase().includes(q) ||
                    (t.player_name || '').toLowerCase().includes(q) ||
                    (t.player_id || '').toLowerCase().includes(q) ||
                    t.user_id.includes(q)
                );
            }
            return true;
        });
    }, [tickets, statusFilter, search]);

    const handleStatus = (ticketId: string, status: string) => {
        router.patch(`/tickets/${ticketId}/status`, { status }, { preserveScroll: true });
    };

    const handleArchive = (ticketId: string, deleteChannel: boolean) => {
        const msg = deleteChannel
            ? 'Archive transcript and DELETE the Discord ticket channel?'
            : 'Archive transcript and LOCK the Discord ticket channel?';
        if (!confirm(msg)) return;
        router.post(`/tickets/${ticketId}/archive`, { delete_channel: deleteChannel }, { preserveScroll: true });
    };

    const handleDelete = (ticketId: string) => {
        if (!confirm('Permanently delete this verification ticket record?')) return;
        router.delete(`/tickets/${ticketId}`, { preserveScroll: true });
    };

    const exportCsv = () => {
        const headers = ['Ticket ID', 'Discord User ID', 'IGN', 'Player ID', 'Player Name', 'Level', 'Status', 'Created At'];
        const rows = filtered.map((t) => [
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

    const statuses = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CLOSED'];

    return (
        <AppLayout title="Tickets & Logs">
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Verification Tickets</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            Review OCR submissions, approve verified players, and archive Discord ticket channels
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={exportCsv}
                            className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
                        >
                            📥 Export CSV
                        </button>
                        <button
                            onClick={() => router.reload({ only: ['tickets'] })}
                            className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium"
                        >
                            🔄 Refresh
                        </button>
                    </div>
                </div>

                {/* Filters */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                        {statuses.map((st) => (
                            <button
                                key={st}
                                onClick={() => setStatusFilter(st)}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                                    statusFilter === st
                                        ? 'bg-brand-500 text-white'
                                        : 'bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
                                }`}
                            >
                                {st} ({st === 'ALL' ? tickets.length : tickets.filter((t) => t.ticket_status === st).length})
                            </button>
                        ))}
                    </div>
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search IGN, Player ID, Discord ID..."
                        className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white w-full sm:w-72"
                    />
                </div>

                {/* Tickets Table */}
                <div className="rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 dark:bg-gray-800/50 text-xs uppercase text-gray-500 dark:text-gray-400">
                                <tr>
                                    <th className="px-5 py-3">Screenshot</th>
                                    <th className="px-5 py-3">Player / IGN</th>
                                    <th className="px-5 py-3">OCR Data</th>
                                    <th className="px-5 py-3">Status</th>
                                    <th className="px-5 py-3">Submitted</th>
                                    <th className="px-5 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                {filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-5 py-12 text-center text-gray-400">
                                            No matching tickets found.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((t) => (
                                        <tr key={t.ticket_id} className="hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                                            <td className="px-5 py-3">
                                                {t.permanent_image_url ? (
                                                    <img
                                                        src={t.permanent_image_url}
                                                        alt="Proof"
                                                        onClick={() => setZoomImage(t.permanent_image_url)}
                                                        className="w-16 h-11 object-cover rounded-lg border border-gray-200 dark:border-gray-700 cursor-zoom-in hover:opacity-80"
                                                    />
                                                ) : (
                                                    <span className="text-xs text-gray-400">No image</span>
                                                )}
                                            </td>
                                            <td className="px-5 py-3">
                                                <p className="font-semibold text-gray-900 dark:text-white">
                                                    {t.player_name || t.in_game_name || 'N/A'}
                                                </p>
                                                <p className="font-mono text-xs text-gray-400">UID: {t.user_id}</p>
                                            </td>
                                            <td className="px-5 py-3">
                                                <p className="font-mono text-xs text-gray-700 dark:text-gray-300">
                                                    ID: {t.player_id || '-'}
                                                </p>
                                                <p className="text-xs text-gray-500">
                                                    Level: {t.player_level ?? '-'}
                                                </p>
                                            </td>
                                            <td className="px-5 py-3">
                                                <span
                                                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                                        t.ticket_status === 'APPROVED'
                                                            ? 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400'
                                                            : t.ticket_status === 'REJECTED'
                                                            ? 'bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-400'
                                                            : t.ticket_status === 'CLOSED'
                                                            ? 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                                                            : 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400'
                                                    }`}
                                                >
                                                    {t.ticket_status}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3 text-xs text-gray-500 dark:text-gray-400">
                                                {t.created_at ? new Date(t.created_at).toLocaleString() : '-'}
                                            </td>
                                            <td className="px-5 py-3 text-right">
                                                <div className="flex flex-wrap justify-end gap-1.5">
                                                    {t.ticket_status !== 'APPROVED' && (
                                                        <button
                                                            onClick={() => handleStatus(t.ticket_id, 'APPROVED')}
                                                            className="px-2.5 py-1 rounded-lg bg-success-500 hover:bg-success-600 text-white text-xs font-medium"
                                                        >
                                                            Approve
                                                        </button>
                                                    )}
                                                    {t.ticket_status !== 'REJECTED' && (
                                                        <button
                                                            onClick={() => handleStatus(t.ticket_id, 'REJECTED')}
                                                            className="px-2.5 py-1 rounded-lg bg-warning-500 hover:bg-warning-600 text-white text-xs font-medium"
                                                        >
                                                            Reject
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => setSelectedTicket(t)}
                                                        className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                                                    >
                                                        Details
                                                    </button>
                                                    <Link
                                                        href={`/transcript/${t.ticket_id}`}
                                                        className="px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-400 text-xs font-medium"
                                                    >
                                                        Transcript
                                                    </Link>
                                                    <button
                                                        onClick={() => handleDelete(t.ticket_id)}
                                                        className="px-2 py-1 rounded-lg text-error-600 hover:bg-error-50 dark:hover:bg-error-500/10 text-xs"
                                                        title="Delete"
                                                    >
                                                        🗑️
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Ticket Details Modal */}
            {selectedTicket && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setSelectedTicket(null)}>
                    <div
                        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                Ticket Details — {selectedTicket.player_name || selectedTicket.in_game_name}
                            </h3>
                            <button onClick={() => setSelectedTicket(null)} className="text-gray-400 hover:text-gray-600">✕</button>
                        </div>

                        {selectedTicket.permanent_image_url && (
                            <img
                                src={selectedTicket.permanent_image_url}
                                alt="Screenshot"
                                className="w-full max-h-72 object-contain rounded-xl bg-gray-950 border border-gray-800"
                            />
                        )}

                        <div className="grid grid-cols-2 gap-3 text-sm">
                            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                                <p className="text-xs text-gray-500">Discord User ID</p>
                                <p className="font-mono font-semibold text-gray-900 dark:text-white">{selectedTicket.user_id}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                                <p className="text-xs text-gray-500">Player ID / Level</p>
                                <p className="font-mono font-semibold text-gray-900 dark:text-white">
                                    {selectedTicket.player_id || '-'} • Lv. {selectedTicket.player_level ?? '-'}
                                </p>
                            </div>
                        </div>

                        {selectedTicket.extracted_text && (
                            <div>
                                <p className="text-xs font-semibold text-gray-500 mb-1">Extracted OCR / Transcript Text</p>
                                <pre className="p-3 rounded-xl bg-gray-950 text-gray-200 text-xs overflow-x-auto max-h-48 whitespace-pre-wrap">
                                    {selectedTicket.extracted_text}
                                </pre>
                            </div>
                        )}

                        <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                            <div className="flex gap-2">
                                <button
                                    onClick={() => handleArchive(selectedTicket.ticket_id, false)}
                                    className="px-3 py-2 rounded-xl bg-gray-700 hover:bg-gray-800 text-white text-xs font-medium"
                                >
                                    🔒 Archive & Lock Channel
                                </button>
                                <button
                                    onClick={() => handleArchive(selectedTicket.ticket_id, true)}
                                    className="px-3 py-2 rounded-xl bg-error-600 hover:bg-error-700 text-white text-xs font-medium"
                                >
                                    🗑️ Archive & Delete Channel
                                </button>
                            </div>
                            <a
                                href={`/transcript/${selectedTicket.ticket_id}/raw`}
                                className="px-3 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-medium"
                            >
                                📥 Download .TXT
                            </a>
                        </div>
                    </div>
                </div>
            )}

            {/* Image Zoom Lightbox */}
            {zoomImage && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 p-4" onClick={() => setZoomImage(null)}>
                    <img src={zoomImage} alt="Zoomed" className="max-w-full max-h-[90vh] rounded-xl shadow-2xl" />
                </div>
            )}
        </AppLayout>
    );
}
