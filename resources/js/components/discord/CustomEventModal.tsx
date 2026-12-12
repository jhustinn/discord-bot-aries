import React, { useEffect, useState } from 'react';
import { useForm } from '@inertiajs/react';
import { useLanguage } from '../../context/LanguageContext';

export interface CustomEventItem {
    id: string;
    event_key: string;
    full_event_type: string;
    name: string;
    description: string;
    icon: string;
    trigger_mode: 'webhook' | 'schedule' | 'manual';
    trigger_url: string;
    schedule_cron: string;
    schedule_timezone: string;
    default_payload?: Record<string, any>;
    is_enabled: boolean;
    trigger_count: number;
    last_triggered_at?: string | null;
}

interface CustomEventModalProps {
    open: boolean;
    onClose: () => void;
    editing: CustomEventItem | null;
}

const ICON_CHOICES = ['⚡', '🔥', '⚔️', '🏆', '📢', '🎥', '🎁', '⏰', '🎮', '💎', '🚀', '📌'];

const SCHEDULE_PRESETS = [
    { cron: '0 20 * * *', labelId: 'Setiap Hari 20:00', labelEn: 'Daily at 20:00' },
    { cron: '0 8 * * *', labelId: 'Setiap Pagi 08:00', labelEn: 'Daily at 08:00' },
    { cron: '0 20 * * 6', labelId: 'Setiap Sabtu 20:00', labelEn: 'Every Sat 20:00' },
    { cron: '0 19 * * 5', labelId: 'Setiap Jumat 19:00', labelEn: 'Every Fri 19:00' },
    { cron: '0 * * * *', labelId: 'Setiap 1 Jam', labelEn: 'Every Hour' },
    { cron: '*/30 * * * *', labelId: 'Setiap 30 Menit', labelEn: 'Every 30 Mins' },
];

export default function CustomEventModal({ open, onClose, editing }: CustomEventModalProps) {
    const { tr, locale } = useLanguage();
    const [keyEditedManually, setKeyEditedManually] = useState(false);

    const form = useForm({
        name: '',
        event_key: '',
        description: '',
        icon: '⚡',
        trigger_mode: 'webhook' as 'webhook' | 'schedule' | 'manual',
        schedule_cron: '0 20 * * *',
        schedule_timezone: 'Asia/Jakarta',
        default_message: '',
        is_enabled: true,
    });

    useEffect(() => {
        if (!open) return;
        if (editing) {
            setKeyEditedManually(true);
            form.setData({
                name: editing.name,
                event_key: editing.event_key,
                description: editing.description || '',
                icon: editing.icon || '⚡',
                trigger_mode: editing.trigger_mode || 'webhook',
                schedule_cron: editing.schedule_cron || '0 20 * * *',
                schedule_timezone: editing.schedule_timezone || 'Asia/Jakarta',
                default_message: (editing.default_payload?.message as string) || '',
                is_enabled: editing.is_enabled,
            });
        } else {
            setKeyEditedManually(false);
            form.setData({
                name: '',
                event_key: '',
                description: '',
                icon: '⚡',
                trigger_mode: 'webhook',
                schedule_cron: '0 20 * * *',
                schedule_timezone: 'Asia/Jakarta',
                default_message: '',
                is_enabled: true,
            });
        }
        form.clearErrors();
    }, [open, editing?.id]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const slugify = (val: string) =>
        val
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 60);

    const handleNameChange = (val: string) => {
        form.setData('name', val);
        if (!keyEditedManually) {
            form.setData('event_key', slugify(val));
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/discord/hooks/custom-events/${editing.id}`, {
                preserveScroll: true,
                onSuccess: () => onClose(),
            });
        } else {
            form.post('/discord/hooks/custom-events', {
                preserveScroll: true,
                onSuccess: () => onClose(),
            });
        }
    };

    const errorList = Object.values(form.errors).filter(Boolean) as string[];

    return (
        <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 overflow-y-auto"
            onClick={onClose}
        >
            <div
                className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0f172a] border border-gray-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-5 py-4 border-b border-gray-100 dark:border-slate-800 bg-gradient-to-r from-[#435ebe]/10 via-transparent to-purple-500/5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#435ebe] text-white flex items-center justify-center text-lg shadow-sm">
                            {form.data.icon || '✨'}
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-gray-900 dark:text-white">
                                {editing
                                    ? tr('Edit Custom Event', 'Edit Custom Event')
                                    : tr('Buat Event Pemicu Sendiri', 'Create Custom Trigger Event')}
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-slate-400">
                                {tr(
                                    'Buat pemicu buatan sendiri (Webhook URL, Jadwal Otomatis, atau Tombol Manual) lalu hubungkan ke Event Hook.',
                                    'Create your own trigger (Webhook URL, Scheduled Cron, or Manual Button) and attach any Event Hook to it.'
                                )}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800"
                    >
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
                    {errorList.length > 0 && (
                        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs text-red-700 dark:text-red-300 space-y-1">
                            {errorList.map((err, i) => (
                                <p key={i}>⚠️ {err}</p>
                            ))}
                        </div>
                    )}

                    {/* Icon Picker */}
                    <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-slate-200 mb-1.5">
                            {tr('Pilih Ikon Event', 'Choose Event Icon')}
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {ICON_CHOICES.map((ic) => (
                                <button
                                    key={ic}
                                    type="button"
                                    onClick={() => form.setData('icon', ic)}
                                    className={`w-9 h-9 rounded-xl border text-base flex items-center justify-center transition-all ${
                                        form.data.icon === ic
                                            ? 'bg-[#435ebe]/15 border-[#435ebe] ring-1 ring-[#435ebe] scale-105'
                                            : 'bg-gray-50 dark:bg-slate-900 border-gray-200 dark:border-slate-800 hover:border-[#435ebe]/50'
                                    }`}
                                >
                                    {ic}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Name & Slug Key */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                            <label className="block text-xs font-bold text-gray-700 dark:text-slate-200 mb-1.5">
                                {tr('Nama Event *', 'Event Name *')}
                            </label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) => handleNameChange(e.target.value)}
                                placeholder={tr('Contoh: Pengingat Clan War', 'e.g. Clan War Reminder')}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]/30 focus:border-[#435ebe]"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-700 dark:text-slate-200 mb-1.5">
                                {tr('Kode Event (Otomatis)', 'Event Key (Auto)')}
                            </label>
                            <div className="flex items-center rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-900 overflow-hidden">
                                <span className="px-2.5 py-2.5 text-xs font-mono text-gray-400 border-r border-gray-200 dark:border-slate-800">
                                    custom:
                                </span>
                                <input
                                    type="text"
                                    value={form.data.event_key}
                                    onChange={(e) => {
                                        setKeyEditedManually(true);
                                        form.setData('event_key', slugify(e.target.value));
                                    }}
                                    placeholder="clan_war_reminder"
                                    className="w-full px-2.5 py-2.5 bg-transparent text-xs font-mono text-gray-900 dark:text-white focus:outline-none"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Trigger Mode Visual Cards */}
                    <div>
                        <label className="block text-xs font-bold text-gray-700 dark:text-slate-200 mb-2">
                            {tr('Cara Event Ini Dipicu *', 'How This Event Triggers *')}
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {[
                                {
                                    id: 'webhook' as const,
                                    icon: '🔗',
                                    title: tr('Webhook URL + Manual', 'Webhook URL + Manual'),
                                    desc: tr('Bisa dipicu dari n8n, website, game, atau tombol dashboard.', 'Trigger via HTTP POST URL (n8n, web, API) or dashboard button.'),
                                },
                                {
                                    id: 'schedule' as const,
                                    icon: '⏰',
                                    title: tr('Jadwal Otomatis', 'Scheduled Timer'),
                                    desc: tr('Berjalan otomatis sesuai jam / hari (mis. setiap hari 20:00).', 'Runs automatically on a repeating schedule (cron).'),
                                },
                                {
                                    id: 'manual' as const,
                                    icon: '🖱️',
                                    title: tr('Manual 1-Klik', '1-Click Manual'),
                                    desc: tr('Jalankan kapan saja lewat tombol Trigger di dashboard.', 'Fire anytime with a 1-click button from the dashboard.'),
                                },
                            ].map((m) => {
                                const active = form.data.trigger_mode === m.id;
                                return (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => form.setData('trigger_mode', m.id)}
                                        className={`p-3 rounded-xl border text-left transition-all space-y-1 ${
                                            active
                                                ? 'bg-[#435ebe]/10 dark:bg-[#435ebe]/20 border-[#435ebe] ring-1 ring-[#435ebe]'
                                                : 'bg-white dark:bg-slate-900/60 border-gray-200 dark:border-slate-800 hover:border-[#435ebe]/50'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-lg">{m.icon}</span>
                                            {active && <span className="text-[10px] font-bold text-[#435ebe] dark:text-indigo-300">✓</span>}
                                        </div>
                                        <p className="text-xs font-bold text-gray-900 dark:text-white">{m.title}</p>
                                        <p className="text-[11px] text-gray-500 dark:text-slate-400 leading-snug">{m.desc}</p>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Schedule Settings (Only when trigger_mode === 'schedule') */}
                    {form.data.trigger_mode === 'schedule' && (
                        <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/50 space-y-3">
                            <div>
                                <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200 mb-2">
                                    ⏰ {tr('Pilih Preset Jadwal Cepat', 'Quick Schedule Presets')}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {SCHEDULE_PRESETS.map((sp) => (
                                        <button
                                            key={sp.cron}
                                            type="button"
                                            onClick={() => form.setData('schedule_cron', sp.cron)}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                                form.data.schedule_cron === sp.cron
                                                    ? 'bg-[#435ebe] text-white border-[#435ebe]'
                                                    : 'bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:border-[#435ebe]'
                                            }`}
                                        >
                                            {locale === 'en' ? sp.labelEn : sp.labelId}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200 mb-1">
                                        {tr('Ekspresi Cron *', 'Cron Expression *')}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={form.data.schedule_cron}
                                        onChange={(e) => form.setData('schedule_cron', e.target.value)}
                                        placeholder="0 20 * * *"
                                        className="w-full px-3 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs font-mono text-gray-900 dark:text-white"
                                    />
                                    <p className="text-[10px] text-indigo-700/80 dark:text-indigo-300/80 mt-1">
                                        {tr('Format: menit jam tanggal bulan hari (0 20 * * * = jam 20:00 tiap hari)', 'Format: min hour day month weekday (0 20 * * * = 20:00 daily)')}
                                    </p>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200 mb-1">
                                        {tr('Zona Waktu', 'Timezone')}
                                    </label>
                                    <select
                                        value={form.data.schedule_timezone}
                                        onChange={(e) => form.setData('schedule_timezone', e.target.value)}
                                        className="w-full px-3 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                                    >
                                        <option value="Asia/Jakarta">Asia/Jakarta (WIB, UTC+7)</option>
                                        <option value="Asia/Makassar">Asia/Makassar (WITA, UTC+8)</option>
                                        <option value="Asia/Jayapura">Asia/Jayapura (WIT, UTC+9)</option>
                                        <option value="UTC">UTC (Universal)</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Description & Default Message */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                            <label className="block text-xs font-bold text-gray-700 dark:text-slate-200 mb-1.5">
                                {tr('Deskripsi Singkat (Opsional)', 'Short Description (Optional)')}
                            </label>
                            <input
                                type="text"
                                value={form.data.description}
                                onChange={(e) => form.setData('description', e.target.value)}
                                placeholder={tr('Dipicu saat clan war akan dimulai...', 'Triggered when clan war is about to start...')}
                                className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-700 dark:text-slate-200 mb-1.5">
                                {tr('Pesan Default {message} (Opsional)', 'Default {message} Payload (Optional)')}
                            </label>
                            <input
                                type="text"
                                value={form.data.default_message}
                                onChange={(e) => form.setData('default_message', e.target.value)}
                                placeholder={tr('Siap-siap! Clan War dimulai 15 menit lagi!', 'Get ready! Clan War starts in 15 minutes!')}
                                className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-gray-900 dark:text-white"
                            />
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-slate-800">
                        <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-slate-300 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={form.data.is_enabled}
                                onChange={(e) => form.setData('is_enabled', e.target.checked)}
                                className="rounded border-gray-300 text-[#435ebe]"
                            />
                            {tr('Event Aktif', 'Event Enabled')}
                        </label>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 rounded-xl border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-600 dark:text-slate-300"
                            >
                                {tr('Batal', 'Cancel')}
                            </button>
                            <button
                                type="submit"
                                disabled={form.processing}
                                className="px-5 py-2 rounded-xl bg-[#435ebe] hover:bg-[#3a51a8] text-white text-xs font-semibold shadow-sm disabled:opacity-50"
                            >
                                {form.processing
                                    ? tr('Menyimpan...', 'Saving...')
                                    : editing
                                    ? tr('💾 Simpan Event', '💾 Save Event')
                                    : tr('✨ Buat Custom Event', '✨ Create Custom Event')}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
