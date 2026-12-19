import React, { useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import { useLanguage } from '../../context/LanguageContext';

export interface AuditLogEntry {
    id: string;
    action: string;
    action_category: string;
    user_id: string;
    username: string;
    target_id: string | null;
    target_type: string | null;
    target_name: string | null;
    details: Record<string, any>;
    old_value: string | null;
    new_value: string | null;
    status: 'success' | 'warning' | 'failed' | string;
    source: string;
    guild_id?: string | null;
    guild_name?: string | null;
    ip_address: string | null;
    created_at: string | null;
}

interface AuditLogDetailModalProps {
    log: AuditLogEntry | null;
    canManageLogs: boolean;
    onClose: () => void;
    onFilterByTarget?: (targetId: string) => void;
    onDeleteLog?: (logId: string) => void;
}

function tryParseJsonObject(val: string | null): Record<string, any> | null {
    if (!val) return null;
    const trimmed = val.trim();
    if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
    try {
        const parsed = JSON.parse(trimmed);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

export default function AuditLogDetailModal({
    log,
    canManageLogs,
    onClose,
    onFilterByTarget,
    onDeleteLog,
}: AuditLogDetailModalProps) {
    const { tr, locale } = useLanguage();
    const [viewMode, setViewMode] = useState<'table' | 'json'>('table');
    const [copiedField, setCopiedField] = useState<string | null>(null);

    const parsedOld = useMemo(() => tryParseJsonObject(log?.old_value ?? null), [log?.old_value]);
    const parsedNew = useMemo(() => tryParseJsonObject(log?.new_value ?? null), [log?.new_value]);

    const diffRows = useMemo(() => {
        if (!parsedOld && !parsedNew) return [];
        const keys = Array.from(new Set([...Object.keys(parsedOld || {}), ...Object.keys(parsedNew || {})]));
        return keys.map((k) => {
            const before = parsedOld ? parsedOld[k] : undefined;
            const after = parsedNew ? parsedNew[k] : undefined;
            const bStr = before === undefined ? '—' : typeof before === 'object' ? JSON.stringify(before) : String(before);
            const aStr = after === undefined ? '—' : typeof after === 'object' ? JSON.stringify(after) : String(after);
            return { key: k, before: bStr, after: aStr, changed: bStr !== aStr };
        });
    }, [parsedOld, parsedNew]);

    const detailEntries = useMemo(() => {
        if (!log?.details || typeof log.details !== 'object') return [];
        return Object.entries(log.details).filter(([, v]) => v !== null && v !== undefined && v !== '');
    }, [log?.details]);

    if (!log) return null;

    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';
    const copyValue = (key: string, value: string) => {
        navigator.clipboard?.writeText(value);
        setCopiedField(key);
        window.setTimeout(() => setCopiedField(null), 1500);
    };

    const statusBadgeClass =
        log.status === 'failed'
            ? 'bg-red-100 text-red-700 dark:bg-red-900/35 dark:text-red-300 border-red-200 dark:border-red-800/50'
            : log.status === 'warning'
            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/35 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/35 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50';

    const sourceBadge =
        log.source === 'discord_server'
            ? { icon: '🏰', label: 'Discord Server', cls: 'bg-violet-100 text-violet-700 dark:bg-violet-900/35 dark:text-violet-300' }
            : log.source === 'discord_bot'
            ? { icon: '🤖', label: 'Discord Bot', cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/35 dark:text-indigo-300' }
            : log.source === 'system'
            ? { icon: '⚙️', label: 'System', cls: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' }
            : { icon: '🌐', label: 'Web Panel', cls: 'bg-sky-100 text-sky-700 dark:bg-sky-900/35 dark:text-sky-300' };

    const isDiscordServerLog = log.source === 'discord_server' || Boolean(log.details?.guild_id || log.guild_id);

    const rawJson = JSON.stringify(log, null, 2);

    return (
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
            onClick={onClose}
        >
            <div
                className="w-full max-w-4xl rounded-2xl bg-white dark:bg-[#0f172a] border border-gray-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-5 py-4 border-b border-gray-100 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-900/70 flex items-start justify-between gap-4 shrink-0">
                    <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-[#435ebe]/15 text-[#435ebe] dark:text-indigo-300 text-[11px] font-bold uppercase tracking-wide">
                                {log.action_category}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-gray-200/80 dark:bg-slate-800 font-mono text-xs font-bold text-gray-900 dark:text-white">
                                {log.action}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase border ${statusBadgeClass}`}>
                                {log.status}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${sourceBadge.cls}`}>
                                {sourceBadge.icon} {sourceBadge.label}
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
                            <span>
                                🕒{' '}
                                {log.created_at
                                    ? new Date(log.created_at).toLocaleString(fmtLocale, {
                                          dateStyle: 'medium',
                                          timeStyle: 'medium',
                                      })
                                    : '-'}
                            </span>
                            <button
                                type="button"
                                onClick={() => copyValue('log_id', log.id)}
                                className="font-mono text-[11px] hover:text-[#435ebe] transition-colors"
                                title={tr('Salin UUID Log', 'Copy Log UUID')}
                            >
                                ID: {log.id} {copiedField === 'log_id' ? '✓' : '📋'}
                            </button>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-slate-800 shrink-0"
                    >
                        ✕
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                    {/* 3-Column Meta Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {/* Actor Card */}
                        <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200/80 dark:border-slate-800 space-y-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                👤 {tr('Aktor (Pelaku)', 'Actor')}
                            </p>
                            <p className="text-sm font-bold text-gray-900 dark:text-white break-words">{log.username}</p>
                            <p className="text-[11px] font-mono text-gray-500 break-all">ID: {log.user_id}</p>
                            {log.details?.actor_email && (
                                <p className="text-[11px] text-gray-500 break-all">{String(log.details.actor_email)}</p>
                            )}
                            {log.details?.actor_role && (
                                <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-[#435ebe]/10 text-[#435ebe] dark:text-indigo-300 text-[10px] font-bold">
                                    {String(log.details.actor_role)}
                                </span>
                            )}
                        </div>

                        {/* Target Card */}
                        <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200/80 dark:border-slate-800 space-y-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                🎯 {tr('Target Objek', 'Target')}
                            </p>
                            <p className="text-sm font-bold text-gray-900 dark:text-white break-words">
                                {log.target_name || log.target_id || '—'}
                            </p>
                            {log.target_type && (
                                <p className="text-[11px] uppercase font-semibold text-gray-500">{log.target_type}</p>
                            )}
                            {log.target_id && (
                                <button
                                    type="button"
                                    onClick={() => copyValue('target_id', log.target_id!)}
                                    className="text-[11px] font-mono text-gray-500 hover:text-[#435ebe] break-all text-left"
                                >
                                    {log.target_id} {copiedField === 'target_id' ? '✓' : '📋'}
                                </button>
                            )}
                            {log.target_type === 'ticket' && log.target_id && (
                                <div className="pt-1">
                                    <Link
                                        href={`/transcript/${log.target_id}`}
                                        className="text-[11px] font-semibold text-[#435ebe] dark:text-indigo-400 hover:underline"
                                    >
                                        📄 {tr('Buka Transkrip Tiket ↗', 'Open Ticket Transcript ↗')}
                                    </Link>
                                </div>
                            )}
                        </div>

                        {/* Network / Discord Server Context Card */}
                        <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200/80 dark:border-slate-800 space-y-1">
                            {isDiscordServerLog ? (
                                <>
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                        🏰 {tr('Konteks Server Discord', 'Discord Server Context')}
                                    </p>
                                    <p className="text-xs font-bold text-gray-900 dark:text-white break-words">
                                        {String(log.guild_name || log.details?.guild_name || 'Discord Server')}
                                    </p>
                                    {(log.guild_id || log.details?.guild_id) && (
                                        <p className="text-[11px] font-mono text-gray-500 break-all">
                                            Guild: {String(log.guild_id || log.details?.guild_id)}
                                        </p>
                                    )}
                                    {log.details?.channel_name && (
                                        <p className="text-[11px] font-mono text-violet-600 dark:text-violet-300">
                                            #{String(log.details.channel_name)}
                                        </p>
                                    )}
                                    {log.details?.reason && (
                                        <p className="text-[11px] text-amber-700 dark:text-amber-300 break-words">
                                            {tr('Alasan:', 'Reason:')} {String(log.details.reason)}
                                        </p>
                                    )}
                                    {log.details?.discord_audit_entry_id && (
                                        <p className="text-[10px] font-mono text-gray-400 break-all">
                                            Entry: {String(log.details.discord_audit_entry_id)}
                                        </p>
                                    )}
                                    {log.details?.jump_url && (
                                        <div className="pt-1">
                                            <a
                                                href={String(log.details.jump_url)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5865F2] hover:underline"
                                            >
                                                🔗 {tr('Buka di Discord ↗', 'Open in Discord ↗')}
                                            </a>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <>
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                        🌐 {tr('Jaringan & Permintaan', 'Network & Request')}
                                    </p>
                                    <p className="text-xs font-mono font-bold text-gray-900 dark:text-white">
                                        IP: {log.ip_address || '—'}
                                    </p>
                                    {(log.details?.http_method || log.details?.request_path) && (
                                        <p className="text-[11px] font-mono text-gray-600 dark:text-slate-300 break-all">
                                            <span className="font-bold text-[#435ebe]">{String(log.details.http_method || '')}</span>{' '}
                                            {String(log.details.request_path || '')}
                                        </p>
                                    )}
                                    {log.details?.http_status && (
                                        <p className="text-[11px] font-mono text-gray-500">
                                            HTTP {String(log.details.http_status)}
                                        </p>
                                    )}
                                    {log.details?.user_agent && (
                                        <p className="text-[10px] text-gray-400 line-clamp-2 break-all" title={String(log.details.user_agent)}>
                                            {String(log.details.user_agent)}
                                        </p>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {/* Visual Before -> After Diff */}
                    {(log.old_value !== null || log.new_value !== null) && (
                        <div className="space-y-2">
                            <p className="text-xs font-bold text-gray-800 dark:text-slate-200">
                                🔀 {tr('Perubahan Nilai (Before → After)', 'Value Changes (Before → After)')}
                            </p>

                            {diffRows.length > 0 ? (
                                <div className="rounded-xl border border-gray-200 dark:border-slate-800 overflow-hidden">
                                    <table className="w-full text-xs">
                                        <thead className="bg-gray-100 dark:bg-slate-900 text-gray-500 dark:text-slate-400">
                                            <tr>
                                                <th className="text-left px-3 py-2 font-semibold">{tr('Kolom', 'Field')}</th>
                                                <th className="text-left px-3 py-2 font-semibold text-red-600 dark:text-red-400">
                                                    {tr('Sebelum', 'Before')}
                                                </th>
                                                <th className="text-left px-3 py-2 font-semibold text-emerald-600 dark:text-emerald-400">
                                                    {tr('Sesudah', 'After')}
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                                            {diffRows.map((row) => (
                                                <tr
                                                    key={row.key}
                                                    className={row.changed ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''}
                                                >
                                                    <td className="px-3 py-2 font-mono font-semibold text-gray-700 dark:text-slate-200">
                                                        {row.key}
                                                    </td>
                                                    <td className="px-3 py-2 font-mono text-red-700 dark:text-red-300 break-all">
                                                        {row.before}
                                                    </td>
                                                    <td className="px-3 py-2 font-mono text-emerald-700 dark:text-emerald-300 break-all">
                                                        {row.after}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="p-3 rounded-xl bg-red-50/80 dark:bg-red-950/25 border border-red-200 dark:border-red-900/50">
                                        <p className="text-[10px] font-bold uppercase text-red-600 dark:text-red-400 mb-1">
                                            {tr('Sebelum (Old Value)', 'Before (Old Value)')}
                                        </p>
                                        <pre className="text-xs font-mono text-red-900 dark:text-red-200 whitespace-pre-wrap break-all">
                                            {log.old_value ?? '—'}
                                        </pre>
                                    </div>
                                    <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/50">
                                        <p className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 mb-1">
                                            {tr('Sesudah (New Value)', 'After (New Value)')}
                                        </p>
                                        <pre className="text-xs font-mono text-emerald-900 dark:text-emerald-200 whitespace-pre-wrap break-all">
                                            {log.new_value ?? '—'}
                                        </pre>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Attachments Strip */}
                    {Array.isArray(log.details?.attachments) && log.details.attachments.length > 0 && (
                        <div className="space-y-1.5">
                            <p className="text-xs font-bold text-gray-800 dark:text-slate-200">
                                📎 {tr('Lampiran File Discord', 'Discord Attachments')} ({log.details.attachments.length})
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {log.details.attachments.map((att: any, idx: number) => {
                                    const url = String(att?.url || '');
                                    const label = String(att?.filename || att?.name || `Attachment ${idx + 1}`);
                                    return url ? (
                                        <a
                                            key={`${label}-${idx}`}
                                            href={url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="px-3 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/30 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                                        >
                                            📎 {label} ↗
                                        </a>
                                    ) : (
                                        <span
                                            key={`${label}-${idx}`}
                                            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-slate-700 text-xs text-gray-500"
                                        >
                                            {label}
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Structured Details + Raw JSON Toggle */}
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-bold text-gray-800 dark:text-slate-200">
                                🧾 {tr('Detail Telemetry & Payload', 'Details & Payload Telemetry')}
                            </p>
                            <div className="flex items-center gap-1.5">
                                <div className="inline-flex rounded-lg bg-gray-100 dark:bg-slate-800 p-0.5 text-[11px]">
                                    <button
                                        type="button"
                                        onClick={() => setViewMode('table')}
                                        className={`px-2.5 py-1 rounded-md font-semibold ${
                                            viewMode === 'table'
                                                ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white shadow-2xs'
                                                : 'text-gray-500'
                                        }`}
                                    >
                                        {tr('Tabel', 'Table')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setViewMode('json')}
                                        className={`px-2.5 py-1 rounded-md font-semibold ${
                                            viewMode === 'json'
                                                ? 'bg-white dark:bg-slate-700 text-gray-900 dark:text-white shadow-2xs'
                                                : 'text-gray-500'
                                        }`}
                                    >
                                        Raw JSON
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => copyValue('raw_json', rawJson)}
                                    className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-slate-700 text-[11px] font-semibold text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800"
                                >
                                    {copiedField === 'raw_json' ? '✓ Copied!' : `📋 ${tr('Salin JSON', 'Copy JSON')}`}
                                </button>
                            </div>
                        </div>

                        {viewMode === 'table' ? (
                            <div className="rounded-xl border border-gray-200 dark:border-slate-800 overflow-hidden">
                                {detailEntries.length === 0 ? (
                                    <p className="text-xs text-gray-400 p-4 text-center">
                                        {tr('Tidak ada metadata tambahan.', 'No extra detail metadata.')}
                                    </p>
                                ) : (
                                    <table className="w-full text-xs">
                                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                                            {detailEntries.map(([k, v]) => (
                                                <tr key={k}>
                                                    <td className="px-3.5 py-2 font-mono font-semibold text-gray-500 dark:text-slate-400 w-44 align-top bg-gray-50/70 dark:bg-slate-900/50">
                                                        {k}
                                                    </td>
                                                    <td className="px-3.5 py-2 font-mono text-gray-800 dark:text-slate-200 break-all whitespace-pre-wrap">
                                                        {typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        ) : (
                            <pre className="p-4 rounded-xl bg-slate-950 text-sky-300 text-xs font-mono overflow-x-auto max-h-80 leading-relaxed">
                                {rawJson}
                            </pre>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-5 py-3 border-t border-gray-100 dark:border-slate-800 bg-gray-50/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                        {log.target_id && onFilterByTarget && (
                            <button
                                type="button"
                                onClick={() => {
                                    onFilterByTarget(log.target_id!);
                                    onClose();
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#435ebe]/10 hover:bg-[#435ebe]/20 text-[#435ebe] dark:text-indigo-300 text-xs font-semibold"
                            >
                                🔍 {tr('Filter Log Target Ini', 'Filter Logs for This Target')}
                            </button>
                        )}
                        {canManageLogs && onDeleteLog && (
                            <button
                                type="button"
                                onClick={() => {
                                    onDeleteLog(log.id);
                                    onClose();
                                }}
                                className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs font-semibold"
                            >
                                🗑️ {tr('Hapus Log', 'Delete Log')}
                            </button>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-1.5 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-semibold"
                    >
                        {tr('Tutup', 'Close')}
                    </button>
                </div>
            </div>
        </div>
    );
}
