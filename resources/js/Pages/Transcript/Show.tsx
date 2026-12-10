import React, { useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import { useLanguage } from '../../context/LanguageContext';

interface TranscriptProps {
    transcript: {
        ticketId: string;
        ticket: {
            ticket_id: string;
            user_id: string;
            in_game_name: string | null;
            player_id: string | null;
            player_name: string | null;
            player_level: number | null;
            ticket_status: string;
            permanent_image_url: string | null;
            created_at: string | null;
        } | null;
        messageCount: number;
        messages: {
            id: string;
            content: string;
            author: { id: string; username: string; displayName: string; avatar: string; isBot: boolean };
            timestamp: string;
            attachments: { id: string; name: string; url: string; contentType: string }[];
            embeds: { title?: string; description?: string; color?: string; footer?: string }[];
        }[];
        screenshotUrl: string | null;
        ocrText: string | null;
        archivedAt: string | null;
        isLive: boolean;
    };
}

export default function TranscriptShow({ transcript }: TranscriptProps) {
    const { tr, locale } = useLanguage();
    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';
    const [zoomImg, setZoomImg] = useState<string | null>(null);
    const t = transcript.ticket;

    return (
        <div className="min-h-screen bg-[#313338] text-[#DBDEE1] py-8 px-4">
            <Head title={`${tr('Transkrip', 'Transcript')} ${transcript.ticketId}`} />

            <div className="max-w-4xl mx-auto space-y-6">
                {/* Header */}
                <div className="rounded-lg bg-[#2B2D31] border border-[#1E1F22] p-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-3">
                            <h1 className="text-xl font-bold text-white">
                                🎫 {tr('Transkrip Tiket', 'Ticket Transcript')}
                            </h1>
                            {t && (
                                <span
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                        t.ticket_status === 'APPROVED'
                                            ? 'bg-[#23A55A] text-white'
                                            : t.ticket_status === 'REJECTED'
                                            ? 'bg-[#F23F43] text-white'
                                            : 'bg-[#FEE75C] text-black'
                                    }`}
                                >
                                    {t.ticket_status}
                                </span>
                            )}
                            {transcript.isLive && (
                                <span className="px-2 py-0.5 rounded text-xs bg-brand-500 text-white">LIVE</span>
                            )}
                        </div>
                        <p className="text-xs text-[#949BA4] mt-1 font-mono">ID: {transcript.ticketId}</p>
                    </div>
                    <div className="flex gap-2">
                        <a
                            href={`/transcript/${transcript.ticketId}/raw`}
                            className="px-4 py-2 rounded-lg bg-[#5865F2] hover:bg-[#4752C4] text-white text-xs font-semibold"
                        >
                            📥 {tr('Unduh .TXT', 'Download .TXT')}
                        </a>
                        <Link
                            href="/tickets"
                            className="px-4 py-2 rounded-lg bg-[#383A40] hover:bg-[#4E5058] text-white text-xs font-semibold"
                        >
                            ← {tr('Kembali ke Tiket', 'Back to Tickets')}
                        </Link>
                    </div>
                </div>

                {/* Metadata */}
                {t && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-4 rounded-lg bg-[#2B2D31] border border-[#1E1F22]">
                            <p className="text-[11px] text-[#949BA4] uppercase">{tr('User Discord', 'Discord User')}</p>
                            <p className="font-mono text-sm font-semibold text-white mt-0.5">{t.user_id}</p>
                        </div>
                        <div className="p-4 rounded-lg bg-[#2B2D31] border border-[#1E1F22]">
                            <p className="text-[11px] text-[#949BA4] uppercase">{tr('Nama In-Game', 'In-Game Name')}</p>
                            <p className="text-sm font-semibold text-white mt-0.5">{t.player_name || t.in_game_name || '-'}</p>
                        </div>
                        <div className="p-4 rounded-lg bg-[#2B2D31] border border-[#1E1F22]">
                            <p className="text-[11px] text-[#949BA4] uppercase">{tr('ID & Level Player', 'Player ID & Level')}</p>
                            <p className="font-mono text-sm font-semibold text-white mt-0.5">
                                {t.player_id || '-'} (Lv.{t.player_level ?? '-'})
                            </p>
                        </div>
                        <div className="p-4 rounded-lg bg-[#2B2D31] border border-[#1E1F22]">
                            <p className="text-[11px] text-[#949BA4] uppercase">{tr('Jumlah Pesan', 'Messages')}</p>
                            <p className="text-sm font-semibold text-white mt-0.5">{transcript.messageCount}</p>
                        </div>
                    </div>
                )}

                {/* Screenshot */}
                {transcript.screenshotUrl && (
                    <div className="rounded-lg bg-[#2B2D31] border border-[#1E1F22] p-5">
                        <p className="text-xs font-semibold uppercase text-[#949BA4] mb-3">{tr('Bukti Verifikasi Permanen', 'Permanent Verification Proof')}</p>
                        <img
                            src={transcript.screenshotUrl}
                            alt="Verification Screenshot"
                            onClick={() => setZoomImg(transcript.screenshotUrl)}
                            className="max-h-80 rounded-lg cursor-zoom-in border border-[#1E1F22]"
                        />
                    </div>
                )}

                {/* Messages Stream */}
                <div className="rounded-lg bg-[#2B2D31] border border-[#1E1F22] p-5 space-y-4">
                    <p className="text-xs font-semibold uppercase text-[#949BA4]">
                        {tr(`Riwayat Percakapan (${transcript.messages.length} pesan)`, `Conversation History (${transcript.messages.length} messages)`)}
                    </p>
                    {transcript.messages.length === 0 ? (
                        <p className="text-sm text-[#949BA4] py-6 text-center">{tr('Belum ada pesan chat yang diarsipkan untuk tiket ini.', 'No chat messages archived for this ticket.')}</p>
                    ) : (
                        transcript.messages.map((m) => (
                            <div key={m.id} className="flex items-start gap-3">
                                <img
                                    src={m.author.avatar}
                                    alt={m.author.username}
                                    className="w-10 h-10 rounded-full object-cover flex-shrink-0"
                                />
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="font-semibold text-white text-sm">{m.author.displayName}</span>
                                        {m.author.isBot && (
                                            <span className="px-1.5 py-0.5 rounded bg-[#5865F2] text-white text-[10px] font-bold">BOT</span>
                                        )}
                                        <span className="text-[11px] text-[#949BA4]">
                                            {new Date(m.timestamp).toLocaleString(fmtLocale)}
                                        </span>
                                    </div>
                                    {m.content && <p className="text-sm text-[#DBDEE1] whitespace-pre-wrap mt-0.5">{m.content}</p>}
                                    {m.attachments?.map((a) => (
                                        <div key={a.id} className="mt-2">
                                            {a.contentType?.startsWith('image/') ? (
                                                <img
                                                    src={a.url}
                                                    alt={a.name}
                                                    onClick={() => setZoomImg(a.url)}
                                                    className="max-h-64 rounded-lg cursor-zoom-in"
                                                />
                                            ) : (
                                                <a href={a.url} target="_blank" rel="noreferrer" className="text-xs text-[#00A8FC] hover:underline">
                                                    📎 {a.name}
                                                </a>
                                            )}
                                        </div>
                                    ))}
                                    {m.embeds?.map((e, idx) => (
                                        <div
                                            key={idx}
                                            className="mt-2 p-3 rounded-lg bg-[#1E1F22] border-l-4 max-w-lg"
                                            style={{ borderLeftColor: e.color || '#5865F2' }}
                                        >
                                            {e.title && <p className="font-semibold text-white text-sm">{e.title}</p>}
                                            {e.description && <p className="text-xs text-[#DBDEE1] whitespace-pre-wrap mt-1">{e.description}</p>}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {zoomImg && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setZoomImg(null)}>
                    <img src={zoomImg} alt="Zoomed" className="max-w-full max-h-[90vh] rounded-lg" />
                </div>
            )}
        </div>
    );
}
