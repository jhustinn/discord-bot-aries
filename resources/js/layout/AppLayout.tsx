import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Head, usePage } from '@inertiajs/react';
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
    const { flash } = usePage<SharedPageProps>().props;
    const { tr } = useLanguage();
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    useEffect(() => {
        if (flash?.success) {
            setToast({ message: flash.success, type: 'success' });
        } else if (flash?.error) {
            setToast({ message: flash.error, type: 'error' });
        }
    }, [flash?.success, flash?.error]);

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(null), 3500);
        return () => clearTimeout(timer);
    }, [toast]);

    return (
        <div className="h-screen flex bg-gray-50 dark:bg-gray-950 overflow-hidden">
            {title && <Head title={title} />}

            {/* Dark Navy Sidebar (SpotV3) */}
            <AppSidebar />

            {/* Main Content Column */}
            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <AppHeader title={title} />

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
