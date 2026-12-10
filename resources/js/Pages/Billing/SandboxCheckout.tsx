import React, { useState } from 'react';
import { Link, router } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
    invoice: {
        id: string;
        invoice_number: string;
        departemen_name?: string | null;
        plan_name?: string | null;
        billing_cycle: string;
        currency: string;
        amount: number;
        status: string;
        expires_at?: string | null;
        paid_at?: string | null;
    };
}

export default function SandboxCheckout({ invoice }: Props) {
    const { tr, locale } = useLanguage();
    const [busy, setBusy] = useState<string | null>(null);

    const simulate = (action: 'pay' | 'fail' | 'expire') => {
        setBusy(action);
        router.post(
            `/billing/sandbox/${invoice.id}/complete`,
            { action },
            {
                onFinish: () => setBusy(null),
            }
        );
    };

    const fmtMoney =
        invoice.currency === 'IDR'
            ? `Rp ${Number(invoice.amount || 0).toLocaleString('id-ID')}`
            : `$${Number(invoice.amount || 0).toFixed(2)}`;

    return (
        <AppLayout title={tr('Sandbox Payment Simulator', 'Sandbox Payment Simulator')}>
            <div className="max-w-lg mx-auto py-8">
                <div className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-lg overflow-hidden">
                    <div className="px-6 py-5 bg-[#435ebe] text-white">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                                🧪 SANDBOX SIMULATOR
                            </span>
                            <span className="font-mono text-xs">{invoice.invoice_number}</span>
                        </div>
                        <h2 className="text-2xl font-bold mt-3">{fmtMoney}</h2>
                        <p className="text-xs text-blue-100 mt-0.5">
                            {invoice.plan_name} ({invoice.billing_cycle}) — {invoice.departemen_name}
                        </p>
                    </div>

                    <div className="p-6 space-y-5">
                        <div className="space-y-2 text-xs text-gray-600 dark:text-gray-300">
                            <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-gray-800">
                                <span>{tr('Nomor Invoice', 'Invoice Number')}</span>
                                <strong className="font-mono text-gray-900 dark:text-white">{invoice.invoice_number}</strong>
                            </div>
                            <div className="flex justify-between py-1.5 border-b border-gray-100 dark:border-gray-800">
                                <span>{tr('Status Saat Ini', 'Current Status')}</span>
                                <strong className="uppercase text-gray-900 dark:text-white">{invoice.status}</strong>
                            </div>
                            {invoice.expires_at && (
                                <div className="flex justify-between py-1.5">
                                    <span>{tr('Batas Waktu', 'Expires At')}</span>
                                    <span>{new Date(invoice.expires_at).toLocaleString(locale === 'en' ? 'en-US' : 'id-ID')}</span>
                                </div>
                            )}
                        </div>

                        {invoice.status === 'pending' ? (
                            <div className="space-y-2.5">
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                    {tr(
                                        'Pilih hasil simulasi pembayaran di bawah untuk mengetes alur aktivasi paket & webhook otomatis:',
                                        'Pick a simulated payment outcome below to test automatic plan activation & webhook fulfillment:'
                                    )}
                                </p>
                                <button
                                    type="button"
                                    disabled={busy !== null}
                                    onClick={() => simulate('pay')}
                                    className="w-full py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
                                >
                                    {busy === 'pay'
                                        ? `⏳ ${tr('Mengaktifkan Paket...', 'Activating Plan...')}`
                                        : `✅ ${tr('Simulasi Pembayaran Berhasil (Bayar Sekarang)', 'Simulate Payment Success (Pay Now)')}`}
                                </button>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        disabled={busy !== null}
                                        onClick={() => simulate('fail')}
                                        className="py-2 rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 text-xs font-semibold disabled:opacity-50"
                                    >
                                        ❌ {tr('Simulasi Gagal', 'Simulate Failed')}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busy !== null}
                                        onClick={() => simulate('expire')}
                                        className="py-2 rounded-lg border border-amber-200 dark:border-amber-900/40 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 text-xs font-semibold disabled:opacity-50"
                                    >
                                        ⌛ {tr('Simulasi Expired', 'Simulate Expired')}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 text-xs font-medium text-center">
                                {tr('Invoice ini sudah diproses dengan status:', 'This invoice has already been processed with status:')}{' '}
                                <strong className="uppercase">{invoice.status}</strong>
                            </div>
                        )}

                        <div className="text-center pt-2">
                            <Link href="/billing" className="text-xs font-semibold text-[#435ebe] hover:underline">
                                ← {tr('Kembali ke Billing', 'Back to Billing')}
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
