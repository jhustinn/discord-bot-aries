import React, { useEffect, useState } from 'react';
import { Head, usePage } from '@inertiajs/react';
import { SidebarProvider, useSidebar } from '../context/SidebarContext';
import AppHeader from './AppHeader';
import AppSidebar from './AppSidebar';
import Backdrop from './Backdrop';
import { SharedPageProps } from '../types';

interface AppLayoutProps {
    title?: string;
    children: React.ReactNode;
}

const LayoutShell: React.FC<AppLayoutProps> = ({ title, children }) => {
    const { isExpanded, isHovered, isMobileOpen } = useSidebar();
    const { flash } = usePage<SharedPageProps>().props;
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
        const timer = setTimeout(() => setToast(null), 4000);
        return () => clearTimeout(timer);
    }, [toast]);

    return (
        <div className="min-h-screen xl:flex bg-gray-50 dark:bg-gray-900">
            {title && <Head title={title} />}

            <div>
                <AppSidebar />
                <Backdrop />
            </div>

            <div
                className={`flex-1 transition-all duration-300 ease-in-out ${
                    isExpanded || isHovered ? 'lg:ml-[290px]' : 'lg:ml-[90px]'
                } ${isMobileOpen ? 'ml-0' : ''}`}
            >
                <AppHeader />
                <main className="p-4 mx-auto max-w-screen-2xl md:p-6">
                    {children}
                </main>
            </div>

            {toast && (
                <div
                    className={`fixed bottom-5 right-5 z-[999999] flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white transition-all ${
                        toast.type === 'success' ? 'bg-success-600' : 'bg-error-600'
                    }`}
                >
                    <span>{toast.type === 'success' ? '✅' : '⚠️'}</span>
                    <span>{toast.message}</span>
                    <button onClick={() => setToast(null)} className="ml-2 opacity-80 hover:opacity-100">
                        ✕
                    </button>
                </div>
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
