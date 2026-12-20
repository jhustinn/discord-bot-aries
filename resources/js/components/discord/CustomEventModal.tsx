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
    next_run_local?: string | null;
}

interface CustomEventModalProps {
    open: boolean;
    onClose: () => void;
    editing: CustomEventItem | null;
}

const ICON_CHOICES = ['⚡', '🔥', '⚔️', '🏆', '📢', '🎥', '🎁', '⏰', '🎮', '💎', '🚀', '📌'];

type ScheduleFreq = 'daily' | 'weekly' | 'monthly' | 'interval';

const WEEKDAYS = [
    { id: 1, shortId: 'Sen', shortEn: 'Mon', fullId: 'Senin', fullEn: 'Monday' },
    { id: 2, shortId: 'Sel', shortEn: 'Tue', fullId: 'Selasa', fullEn: 'Tuesday' },
    { id: 3, shortId: 'Rab', shortEn: 'Wed', fullId: 'Rabu', fullEn: 'Wednesday' },
    { id: 4, shortId: 'Kam', shortEn: 'Thu', fullId: 'Kamis', fullEn: 'Thursday' },
    { id: 5, shortId: 'Jum', shortEn: 'Fri', fullId: 'Jumat', fullEn: 'Friday' },
    { id: 6, shortId: 'Sab', shortEn: 'Sat', fullId: 'Sabtu', fullEn: 'Saturday' },
    { id: 0, shortId: 'Min', shortEn: 'Sun', fullId: 'Minggu', fullEn: 'Sunday' },
];

const INTERVAL_OPTIONS = [
    { cron: '*/5 * * * *', labelId: 'Setiap 5 Menit', labelEn: 'Every 5 Mins' },
    { cron: '*/15 * * * *', labelId: 'Setiap 15 Menit', labelEn: 'Every 15 Mins' },
    { cron: '*/30 * * * *', labelId: 'Setiap 30 Menit', labelEn: 'Every 30 Mins' },
    { cron: '0 * * * *', labelId: 'Setiap 1 Jam', labelEn: 'Every 1 Hour' },
    { cron: '0 */2 * * *', labelId: 'Setiap 2 Jam', labelEn: 'Every 2 Hours' },
    { cron: '0 */6 * * *', labelId: 'Setiap 6 Jam', labelEn: 'Every 6 Hours' },
];

function parseCronToVisual(cron: string): {
    freq: ScheduleFreq;
    time: string;
    days: number[];
    monthDay: number;
    intervalCron: string;
} {
    const clean = (cron || '0 20 * * *').trim();
    const matchedInterval = INTERVAL_OPTIONS.find((o) => o.cron === clean);
    if (matchedInterval) {
        return { freq: 'interval', time: '20:00', days: [6], monthDay: 1, intervalCron: matchedInterval.cron };
    }

    const parts = clean.split(/\s+/);
    if (parts.length === 5) {
        const [minStr, hourStr, domStr, , dowStr] = parts;
        const min = /^\d+$/.test(minStr) ? Math.min(59, Math.max(0, parseInt(minStr, 10))) : 0;
        const hour = /^\d+$/.test(hourStr) ? Math.min(23, Math.max(0, parseInt(hourStr, 10))) : 20;
        const time = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;

        if (dowStr !== '*' && /^[\d,]+$/.test(dowStr)) {
            const parsedDays = dowStr
                .split(',')
                .map((n) => parseInt(n, 10))
                .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 6);
            return { freq: 'weekly', time, days: parsedDays.length ? parsedDays : [6], monthDay: 1, intervalCron: '0 * * * *' };
        }
        if (domStr !== '*' && /^\d+$/.test(domStr)) {
            const d = Math.min(28, Math.max(1, parseInt(domStr, 10)));
            return { freq: 'monthly', time, days: [6], monthDay: d, intervalCron: '0 * * * *' };
        }
        if (/^\d+$/.test(minStr) && /^\d+$/.test(hourStr) && domStr === '*' && dowStr === '*') {
            return { freq: 'daily', time, days: [6], monthDay: 1, intervalCron: '0 * * * *' };
        }
    }

    return { freq: 'daily', time: '20:00', days: [6], monthDay: 1, intervalCron: '0 * * * *' };
}

function buildCronFromVisual(
    freq: ScheduleFreq,
    time: string,
    days: number[],
    monthDay: number,
    intervalCron: string
): string {
    if (freq === 'interval') return intervalCron;
    const [hStr, mStr] = (time || '20:00').split(':');
    const h = Number.isNaN(parseInt(hStr, 10)) ? 20 : parseInt(hStr, 10);
    const m = Number.isNaN(parseInt(mStr, 10)) ? 0 : parseInt(mStr, 10);

    if (freq === 'weekly') {
        const sortedDays = days.length > 0 ? Array.from(new Set(days)).sort((a, b) => a - b) : [6];
        return `${m} ${h} * * ${sortedDays.join(',')}`;
    }
    if (freq === 'monthly') {
        return `${m} ${h} ${Math.min(28, Math.max(1, monthDay))} * *`;
    }
    return `${m} ${h} * * *`;
}

function tzShortLabel(tz: string): string {
    if (tz === 'Asia/Jakarta') return 'WIB';
    if (tz === 'Asia/Makassar') return 'WITA';
    if (tz === 'Asia/Jayapura') return 'WIT';
    return 'UTC';
}

function formatTimeInTimezone(tz: string, offsetMinutes = 0, baseTimestamp?: number): string {
    try {
        const dt = new Date((baseTimestamp ?? Date.now()) + offsetMinutes * 60_000);
        const formatted = new Intl.DateTimeFormat('en-GB', {
            timeZone: tz,
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            hourCycle: 'h23',
        }).format(dt);
        return formatted.replace(/^24:/, '00:');
    } catch {
        return '08:00';
    }
}

function hourPeriodLabel(hour: number, isEn: boolean): string {
    if (hour === 0) return isEn ? 'Midnight' : 'Tengah Malam';
    if (hour <= 10) return isEn ? 'Morning' : 'Pagi';
    if (hour <= 14) return isEn ? 'Noon' : 'Siang';
    if (hour <= 17) return isEn ? 'Afternoon' : 'Sore';
    return isEn ? 'Evening' : 'Malam';
}

export default function CustomEventModal({ open, onClose, editing }: CustomEventModalProps) {
    const { tr, locale } = useLanguage();
    const [keyEditedManually, setKeyEditedManually] = useState(false);
    const [schedFreq, setSchedFreq] = useState<ScheduleFreq>('daily');
    const [schedTime, setSchedTime] = useState('20:00');
    const [schedDays, setSchedDays] = useState<number[]>([6]);
    const [schedMonthDay, setSchedMonthDay] = useState<number>(1);
    const [schedIntervalCron, setSchedIntervalCron] = useState<string>('0 * * * *');
    const [showAdvancedCron, setShowAdvancedCron] = useState(false);
    const [clockTick, setClockTick] = useState<number>(() => Date.now());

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

    const syncVisualToCron = (
        nextFreq: ScheduleFreq,
        nextTime: string,
        nextDays: number[],
        nextMonthDay: number,
        nextIntervalCron: string
    ) => {
        const cron = buildCronFromVisual(nextFreq, nextTime, nextDays, nextMonthDay, nextIntervalCron);
        form.setData('schedule_cron', cron);
    };

    useEffect(() => {
        if (!open) return;
        setShowAdvancedCron(false);
        if (editing) {
            setKeyEditedManually(true);
            const parsed = parseCronToVisual(editing.schedule_cron || '0 20 * * *');
            setSchedFreq(parsed.freq);
            setSchedTime(parsed.time);
            setSchedDays(parsed.days);
            setSchedMonthDay(parsed.monthDay);
            setSchedIntervalCron(parsed.intervalCron);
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
            setSchedFreq('daily');
            setSchedTime('20:00');
            setSchedDays([6]);
            setSchedMonthDay(1);
            setSchedIntervalCron('0 * * * *');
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
        setClockTick(Date.now());
        const timer = window.setInterval(() => setClockTick(Date.now()), 15_000);
        return () => window.clearInterval(timer);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const tzShort = tzShortLabel(form.data.schedule_timezone);
    const currentTzTime = formatTimeInTimezone(form.data.schedule_timezone, 0, clockTick);
    const [rawH, rawM] = (schedTime || '20:00').split(':');
    const parsedH = Math.min(23, Math.max(0, Number.isNaN(parseInt(rawH, 10)) ? 20 : parseInt(rawH, 10)));
    const parsedM = Math.min(59, Math.max(0, Number.isNaN(parseInt(rawM, 10)) ? 0 : parseInt(rawM, 10)));
    const schedHour = String(parsedH).padStart(2, '0');
    const schedMinute = String(parsedM).padStart(2, '0');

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

                    {/* Schedule Settings — Beginner-Friendly Visual Builder */}
                    {form.data.trigger_mode === 'schedule' && (
                        <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/50 space-y-4">
                            {/* Step A: Pick Frequency */}
                            <div>
                                <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200 mb-2">
                                    ⏰ {tr('Seberapa Sering Dijalankan?', 'How Often Should It Run?')}
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                    {[
                                        { id: 'daily' as const, icon: '☀️', label: tr('Setiap Hari', 'Every Day') },
                                        { id: 'weekly' as const, icon: '📅', label: tr('Setiap Minggu', 'Weekly') },
                                        { id: 'monthly' as const, icon: '🗓️', label: tr('Setiap Bulan', 'Monthly') },
                                        { id: 'interval' as const, icon: '🔄', label: tr('Menit / Jam', 'Mins / Hours') },
                                    ].map((f) => {
                                        const active = schedFreq === f.id;
                                        return (
                                            <button
                                                key={f.id}
                                                type="button"
                                                onClick={() => {
                                                    setSchedFreq(f.id);
                                                    syncVisualToCron(f.id, schedTime, schedDays, schedMonthDay, schedIntervalCron);
                                                }}
                                                className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-1.5 ${
                                                    active
                                                        ? 'bg-[#435ebe] text-white border-[#435ebe] shadow-sm'
                                                        : 'bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 hover:border-[#435ebe]'
                                                }`}
                                            >
                                                <span>{f.icon}</span>
                                                <span>{f.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Step B: Frequency-Specific Controls */}
                            {schedFreq === 'interval' ? (
                                <div>
                                    <label className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200 mb-1.5">
                                        {tr('Pilih Jeda Waktu', 'Choose Repeat Interval')}
                                    </label>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                        {INTERVAL_OPTIONS.map((opt) => {
                                            const active = schedIntervalCron === opt.cron;
                                            return (
                                                <button
                                                    key={opt.cron}
                                                    type="button"
                                                    onClick={() => {
                                                        setSchedIntervalCron(opt.cron);
                                                        syncVisualToCron('interval', schedTime, schedDays, schedMonthDay, opt.cron);
                                                    }}
                                                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                                                        active
                                                            ? 'bg-[#435ebe] text-white border-[#435ebe]'
                                                            : 'bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-800 text-gray-700 dark:text-slate-200 hover:border-[#435ebe]'
                                                    }`}
                                                >
                                                    {locale === 'en' ? opt.labelEn : opt.labelId}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {/* Day of Week multi-select pills */}
                                    {schedFreq === 'weekly' && (
                                        <div>
                                            <label className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200 mb-1.5">
                                                {tr('Pilih Hari (bisa lebih dari satu)', 'Pick Days (multi-select)')}
                                            </label>
                                            <div className="grid grid-cols-7 gap-1.5">
                                                {WEEKDAYS.map((d) => {
                                                    const active = schedDays.includes(d.id);
                                                    return (
                                                        <button
                                                            key={d.id}
                                                            type="button"
                                                            onClick={() => {
                                                                const next = active
                                                                    ? schedDays.length > 1
                                                                        ? schedDays.filter((x) => x !== d.id)
                                                                        : schedDays
                                                                    : [...schedDays, d.id];
                                                                setSchedDays(next);
                                                                syncVisualToCron('weekly', schedTime, next, schedMonthDay, schedIntervalCron);
                                                            }}
                                                            className={`py-2 rounded-lg text-xs font-bold border transition-all ${
                                                                active
                                                                    ? 'bg-[#435ebe] text-white border-[#435ebe] shadow-2xs'
                                                                    : 'bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-800 text-gray-600 dark:text-slate-300 hover:border-[#435ebe]'
                                                            }`}
                                                        >
                                                            {locale === 'en' ? d.shortEn : d.shortId}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* Day of Month picker */}
                                    {schedFreq === 'monthly' && (
                                        <div>
                                            <label className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200 mb-1">
                                                {tr('Setiap Tanggal Berapa?', 'Which Day of the Month?')}
                                            </label>
                                            <select
                                                value={schedMonthDay}
                                                onChange={(e) => {
                                                    const d = parseInt(e.target.value, 10) || 1;
                                                    setSchedMonthDay(d);
                                                    syncVisualToCron('monthly', schedTime, schedDays, d, schedIntervalCron);
                                                }}
                                                className="w-full sm:w-52 px-3 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs font-semibold text-gray-900 dark:text-white"
                                            >
                                                {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                                                    <option key={day} value={day}>
                                                        {tr(`Tanggal ${day}`, `Day ${day}`)}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    {/* Time (24-hour) + Timezone */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <div className="flex items-center justify-between gap-2 mb-1">
                                                <label className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                                                    🕒 {tr('Jam Eksekusi (24 Jam)', 'Run at Time (24h)')}
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const target = formatTimeInTimezone(form.data.schedule_timezone, 2);
                                                        setSchedTime(target);
                                                        syncVisualToCron(schedFreq, target, schedDays, schedMonthDay, schedIntervalCron);
                                                    }}
                                                    className="px-2 py-0.5 rounded-md bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-900/60 dark:hover:bg-indigo-800/80 text-[10px] font-bold text-indigo-700 dark:text-indigo-200 transition-colors"
                                                >
                                                    +2m {tr('Tes', 'Test')}
                                                </button>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <select
                                                    aria-label={tr('Jam (00-23)', 'Hour (00-23)')}
                                                    value={schedHour}
                                                    onChange={(e) => {
                                                        const nextTime = `${e.target.value}:${schedMinute}`;
                                                        setSchedTime(nextTime);
                                                        syncVisualToCron(schedFreq, nextTime, schedDays, schedMonthDay, schedIntervalCron);
                                                    }}
                                                    className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-sm font-bold text-gray-900 dark:text-white"
                                                >
                                                    {Array.from({ length: 24 }, (_, h) => {
                                                        const hh = String(h).padStart(2, '0');
                                                        return (
                                                            <option key={hh} value={hh}>
                                                                {hh} — {hourPeriodLabel(h, locale === 'en')}
                                                            </option>
                                                        );
                                                    })}
                                                </select>
                                                <span className="text-sm font-extrabold text-indigo-900 dark:text-indigo-200">:</span>
                                                <select
                                                    aria-label={tr('Menit (00-59)', 'Minute (00-59)')}
                                                    value={schedMinute}
                                                    onChange={(e) => {
                                                        const nextTime = `${schedHour}:${e.target.value}`;
                                                        setSchedTime(nextTime);
                                                        syncVisualToCron(schedFreq, nextTime, schedDays, schedMonthDay, schedIntervalCron);
                                                    }}
                                                    className="w-20 px-2.5 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-sm font-bold text-gray-900 dark:text-white"
                                                >
                                                    {Array.from({ length: 60 }, (_, m) => {
                                                        const mm = String(m).padStart(2, '0');
                                                        return (
                                                            <option key={mm} value={mm}>
                                                                {mm}
                                                            </option>
                                                        );
                                                    })}
                                                </select>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200 mb-1">
                                                🌍 {tr('Zona Waktu', 'Timezone')}
                                            </label>
                                            <select
                                                value={form.data.schedule_timezone}
                                                onChange={(e) => form.setData('schedule_timezone', e.target.value)}
                                                className="w-full px-3 py-2.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs font-semibold text-gray-900 dark:text-white"
                                            >
                                                <option value="Asia/Jakarta">WIB — Asia/Jakarta (UTC+7)</option>
                                                <option value="Asia/Makassar">WITA — Asia/Makassar (UTC+8)</option>
                                                <option value="Asia/Jayapura">WIT — Asia/Jayapura (UTC+9)</option>
                                                <option value="UTC">UTC (Universal)</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Human-Readable Live Schedule Summary */}
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-col gap-0.5 text-xs text-gray-800 dark:text-slate-200">
                                    <div className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                        <span>
                                            <strong>{tr('Jadwal aktif:', 'Will run:')}</strong>{' '}
                                            {schedFreq === 'interval'
                                                ? (() => {
                                                      const found = INTERVAL_OPTIONS.find((o) => o.cron === schedIntervalCron);
                                                      return found
                                                          ? locale === 'en'
                                                              ? found.labelEn
                                                              : found.labelId
                                                          : form.data.schedule_cron;
                                                  })()
                                                : schedFreq === 'daily'
                                                ? tr(`Setiap hari pukul ${schedTime}`, `Every day at ${schedTime}`)
                                                : schedFreq === 'weekly'
                                                ? tr(
                                                      `Setiap ${WEEKDAYS.filter((d) => schedDays.includes(d.id))
                                                          .map((d) => d.fullId)
                                                          .join(', ')} pukul ${schedTime}`,
                                                      `Every ${WEEKDAYS.filter((d) => schedDays.includes(d.id))
                                                          .map((d) => d.fullEn)
                                                          .join(', ')} at ${schedTime}`
                                                  )
                                                : tr(
                                                      `Setiap tanggal ${schedMonthDay} pukul ${schedTime}`,
                                                      `Every month on day ${schedMonthDay} at ${schedTime}`
                                                  )}
                                            {schedFreq !== 'interval' && (
                                                <span className="text-gray-400"> ({tzShort})</span>
                                            )}
                                        </span>
                                    </div>
                                    <span className="pl-4 text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                                        🕒 {tr('Sekarang', 'Now')} ({tzShort}): <strong>{currentTzTime}</strong>
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setShowAdvancedCron((v) => !v)}
                                    className="text-[11px] font-semibold text-[#435ebe] dark:text-indigo-400 hover:underline"
                                >
                                    {showAdvancedCron
                                        ? tr('Sembunyikan Cron', 'Hide Cron')
                                        : tr('Mode Lanjutan (Cron)', 'Advanced (Cron)')}
                                </button>
                            </div>

                            {/* Optional Collapsible Raw Cron Input */}
                            {showAdvancedCron && (
                                <div className="pt-1">
                                    <label className="block text-[11px] font-bold text-indigo-900 dark:text-indigo-200 mb-1">
                                        {tr('Ekspresi Cron Manual (Opsional)', 'Manual Cron Expression (Optional)')}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={form.data.schedule_cron}
                                        onChange={(e) => form.setData('schedule_cron', e.target.value)}
                                        placeholder="0 20 * * *"
                                        className="w-full px-3 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs font-mono text-gray-900 dark:text-white"
                                    />
                                </div>
                            )}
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
