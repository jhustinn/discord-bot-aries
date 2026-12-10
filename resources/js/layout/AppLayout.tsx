import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Head, Link, usePage } from '@inertiajs/react';
import { SidebarProvider } from '../context/SidebarContext';
import { useLanguage } from '../context/LanguageContext';
import AppHeader from './AppHeader';
import AppSidebar from './AppSidebar';
import Breadcrumb from './Breadcrumb';
import { SharedPageProps } from '../types';

interface AppLayoutProps {
    title?: string;
    children: React.ReactNode;
}

const LayoutShell: React.FC<AppLayoutProps> = ({ title, children }) => {
    const { flash, branding, subscription } = usePage<SharedPageProps>().props;
    const { tr } = useLanguage();
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    // Apply client white-label favicon & primary accent color dynamically
    useEffect(() => {
        if (typeof document === 'undefined') return;
        if (branding?.primary_color) {
            document.documentElement.style.setProperty('--color-brand-500', branding.primary_color);
        }
        if (branding?.favicon_url) {
            let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
            if (!link) {
                link = document.createElement('link');
                link.rel = 'icon';
                document.head.appendChild(link);
            }
            link.href = branding.favicon_url;
        }
    }, [branding?.primary_color, branding?.favicon_url]);

    useEffect(() => {
        if (flash?.success) {
            setToast({ message: flash.success, type: 'success' });
        } else if (flash?.error) {
            setToast({ message: flash.error, type: 'error' });
        }
    }, [flash?.success, flash?.error]);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(null), 4000);
        return () => clearTimeout(timer);
    }, [toast]);

    return (
        <div className="h-screen flex bg-gray-50 dark:bg-gray-950 overflow-hidden">
            {title && <Head title={`${title} — ${branding?.brand_name || 'ARIES Command'}`} />}

            {/* Dark Navy Sidebar (SpotV3) */}
            <AppSidebar />

            {/* Main Content Column */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <AppHeader title={title} />

                {/* Subscription Grace Period / Expiry Warning Banner */}
                {subscription && (subscription.is_grace_period || subscription.is_locked || subscription.is_expiring_soon) && (
                    <div
                        className={`px-4 md:px-6 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 border-b ${
                            subscription.is_locked
                                ? 'bg-red-600 text-white border-red-700'
                                : subscription.is_grace_period
                                ? 'bg-amber-500 text-white border-amber-600'
                                : 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800'
                        }`}
                    >
                        <div className="flex items-center gap-2 font-medium">
                            <span>{subscription.is_locked ? '🔒' : subscription.is_grace_period ? '⚠️' : '🔔'}</span>
                            <span>
                                {subscription.is_locked
                                    ? tr(
                                          `Langganan paket ${subscription.plan.name} telah berakhir. Perpanjang sekarang untuk membuka kembali seluruh modul.`,
                                          `Your ${subscription.plan.name} subscription has expired. Renew now to restore full access.`
                                      )
                                    : subscription.is_grace_period
                                    ? tr(
                                          `Masa Tenggang (Grace Period): Paket ${subscription.plan.name} melewati jatuh tempo! Sisa ${subscription.grace_days_remaining ?? 0} hari sebelum panel terkunci.`,
                                          `Grace Period: Your ${subscription.plan.name} plan is past due! ${subscription.grace_days_remaining ?? 0} day(s) remaining before panel lockout.`
                                      )
                                    : tr(
                                          `Paket ${subscription.plan.name} akan berakhir dalam ${subscription.days_remaining ?? 0} hari.`,
                                          `Your ${subscription.plan.name} plan expires in ${subscription.days_remaining ?? 0} day(s).`
                                      )}
                            </span>
                        </div>
                        <Link
                            href="/billing"
                            className={`px-3 py-1 rounded-md text-xs font-semibold shrink-0 transition-colors ${
                                subscription.is_locked || subscription.is_grace_period
                                    ? 'bg-white text-gray-900 hover:bg-gray-100'
                                    : 'bg-[#435ebe] text-white hover:bg-[#3a51a8]'
                            }`}
                        >
                            {tr('Perpanjang / Upgrade →', 'Renew / Upgrade →')}
                        </Link>
                    </div>
                )}

                <main className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6">
                    <Breadcrumb pageTitle={title} />
                    {children}
                </main>
            </div>

            {/* SpotV3 Floating Toast Notification */}
            {typeof document !== 'undefined' &&
                toast &&
                createPortal(
                    <div className="fixed top-20 right-6 z-[9999] max-w-sm w-full pointer-events-auto">
                        <div
                            className={`flex items-center gap-3 px-4 py-3.5 rounded-xl shadow-xl border text-white font-medium ${
                                toast.type === 'success'
                                    ? 'bg-emerald-600 border-emerald-500 shadow-emerald-950/20'
                                    : 'bg-rose-600 border-rose-500 shadow-rose-950/20'
                            }`}
                        >
                            {toast.type === 'success' ? (
                                <svg className="w-5 h-5 shrink-0 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                                </svg>
                            ) : (
                                <svg className="w-5 h-5 shrink-0 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            )}
                            <p className="text-sm leading-snug flex-1">{toast.message}</p>
                            <button
                                type="button"
                                onClick={() => setToast(null)}
                                className="shrink-0 p-1 hover:bg-white/20 rounded-lg transition-colors text-white/90 hover:text-white"
                                aria-label={tr('Tutup', 'Close')}
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
};

export default function AppLayout({ title, children }: AppLayoutProps) {
    return (
        <SidebarProvider>
            <LayoutShell title={title}>{children}</LayoutShell>
        </SidebarProvider>
    );
}
