import React, { useState, useRef, useEffect } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { SharedPageProps } from '../../types';

export default function UserDropdown() {
    const { auth } = usePage<SharedPageProps>().props;
    const user = auth?.user;
    const [isOpen, setIsOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    const handleLogout = () => {
        setIsOpen(false);
        router.post('/logout');
    };

    const initials = (user?.name || 'AD')
        .split(' ')
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    return (
        <div className="relative" ref={ref}>
            <button
                onClick={() => setIsOpen((o) => !o)}
                className="flex items-center gap-2.5 text-gray-700 dark:text-gray-300"
            >
                <div className="w-10 h-10 rounded-full bg-brand-500 text-white font-semibold text-sm flex items-center justify-center shadow-sm">
                    {initials}
                </div>
                <span className="hidden sm:block text-sm font-medium">{user?.name || 'Admin'}</span>
                <svg
                    className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    viewBox="0 0 18 20"
                    fill="none"
                >
                    <path
                        d="M4.3125 8.65625L9 13.3437L13.6875 8.65625"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
            </button>

            {isOpen && (
                <div className="absolute right-0 mt-3 w-64 rounded-2xl border border-gray-200 bg-white p-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-dark z-50">
                    <div className="pb-3 mb-2 border-b border-gray-100 dark:border-gray-800">
                        <p className="text-sm font-semibold text-gray-800 dark:text-white">{user?.name || 'Admin'}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{user?.email}</p>
                        <span className="inline-block mt-1 px-2 py-0.5 text-[11px] font-medium rounded-full bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                            {user?.role_label || user?.role || 'Admin'}
                        </span>
                    </div>

                    {user?.is_superadmin && (
                        <>
                            <Link
                                href="/departemen"
                                onClick={() => setIsOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 rounded-lg hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                            >
                                <span>🏢</span>
                                <span>Clients / Departemen</span>
                            </Link>
                            <Link
                                href="/admin-users"
                                onClick={() => setIsOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 rounded-lg hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                            >
                                <span>👑</span>
                                <span>Admin Accounts (RBAC)</span>
                            </Link>
                        </>
                    )}
                    {(!user?.allowed_menus || user.allowed_menus.includes('settings')) && (
                        <Link
                            href="/settings"
                            onClick={() => setIsOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 rounded-lg hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                        >
                            <span>⚙️</span>
                            <span>System Settings</span>
                        </Link>
                    )}
                    {(!user?.allowed_menus || user.allowed_menus.includes('bot-monitor')) && (
                        <Link
                            href="/bot-monitor"
                            onClick={() => setIsOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 rounded-lg hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                        >
                            <span>🤖</span>
                            <span>Bot Monitor</span>
                        </Link>
                    )}

                    <button
                        onClick={handleLogout}
                        className="w-full mt-2 flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-error-600 rounded-lg hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10"
                    >
                        <span>🚪</span>
                        <span>Sign Out</span>
                    </button>
                </div>
            )}
        </div>
    );
}
