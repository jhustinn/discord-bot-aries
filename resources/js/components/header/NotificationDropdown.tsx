import React, { useState, useRef, useEffect } from 'react';
import { router, usePage } from '@inertiajs/react';
import { SharedPageProps } from '../../types';
import { useLanguage } from '../../context/LanguageContext';

export default function NotificationDropdown() {
    const { notifications } = usePage<SharedPageProps>().props;
    const { t, locale } = useLanguage();
    const items = notifications?.items ?? [];
    const unreadCount = notifications?.unread_count ?? 0;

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

    const handleMarkRead = (id: string, link?: string | null) => {
        router.patch(
            `/notifications/${id}/read`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    if (link) {
                        setIsOpen(false);
                        router.visit(link);
                    }
                },
            }
        );
    };

    const handleMarkAllRead = () => {
        router.post('/notifications/mark-all-read', {}, { preserveScroll: true });
    };

    const handleClearRead = () => {
        router.post('/notifications/clear-all', {}, { preserveScroll: true });
    };

    const handleDelete = (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        router.delete(`/notifications/${id}`, { preserveScroll: true });
    };

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setIsOpen((o) => !o)}
                className="relative p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors focus:outline-none"
                title={t('header.notifications')}
                aria-label={t('header.notifications')}
            >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
                    />
                </svg>

                {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-red-500 rounded-full border-2 border-white dark:border-gray-900">
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl shadow-xl z-50 overflow-hidden flex flex-col max-h-[480px]">
                    <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0 bg-gray-50/60 dark:bg-gray-800/30">
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-gray-900 dark:text-white">{t('header.notifications')}</span>
                            {unreadCount > 0 && (
                                <span className="px-2 py-0.5 text-xs font-semibold bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400 rounded-full">
                                    {t('header.newCount', { count: unreadCount })}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2.5 text-xs">
                            {unreadCount > 0 && (
                                <button
                                    type="button"
                                    onClick={handleMarkAllRead}
                                    className="text-[#435ebe] dark:text-blue-400 hover:underline font-medium"
                                >
                                    {t('header.markAllRead')}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleClearRead}
                                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                            >
                                {t('header.clearRead')}
                            </button>
                        </div>
                    </div>

                    <div className="overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800/60 flex-1 custom-scrollbar">
                        {items.length === 0 ? (
                            <div className="p-8 text-center">
                                <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center mx-auto mb-2 text-gray-400">
                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
                                        />
                                    </svg>
                                </div>
                                <p className="text-sm font-medium text-gray-600 dark:text-gray-300">{t('header.noNotifications')}</p>
                                <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t('header.allReadDesc')}</p>
                            </div>
                        ) : (
                            items.map((n) => (
                                <div
                                    key={n.id}
                                    onClick={() => handleMarkRead(n.id, n.link)}
                                    className={`p-3.5 hover:bg-gray-50 dark:hover:bg-gray-800/50 cursor-pointer transition-colors flex items-start gap-3 group ${
                                        !n.is_read ? 'bg-blue-50/40 dark:bg-blue-900/10' : ''
                                    }`}
                                >
                                    <div className="pt-1 shrink-0">
                                        <span
                                            className={`block w-2 h-2 rounded-full ${
                                                n.is_read
                                                    ? 'bg-transparent'
                                                    : 'bg-[#435ebe] ring-4 ring-[#435ebe]/15'
                                            }`}
                                        />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h4
                                            className={`text-xs truncate ${
                                                n.is_read
                                                    ? 'font-medium text-gray-700 dark:text-gray-300'
                                                    : 'font-semibold text-gray-900 dark:text-white'
                                            }`}
                                        >
                                            {n.title}
                                        </h4>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mt-0.5 leading-relaxed">
                                            {n.message}
                                        </p>
                                        {n.created_at && (
                                            <p className="text-[10px] text-gray-400 mt-1">
                                                {new Date(n.created_at).toLocaleString(locale === 'en' ? 'en-US' : 'id-ID')}
                                            </p>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={(e) => handleDelete(e, n.id)}
                                        className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 rounded transition-opacity"
                                        title={t('common.delete')}
                                    >
                                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
