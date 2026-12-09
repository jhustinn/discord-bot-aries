import React, { useState, useRef, useEffect } from 'react';
import { router, usePage } from '@inertiajs/react';
import { SharedPageProps } from '../../types';

export default function NotificationDropdown() {
    const { notifications } = usePage<SharedPageProps>().props;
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
        router.patch(`/notifications/${id}/read`, {}, {
            preserveScroll: true,
            onSuccess: () => {
                if (link) {
                    setIsOpen(false);
                    router.visit(link);
                }
            },
        });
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
                onClick={() => setIsOpen((o) => !o)}
                className="relative flex items-center justify-center text-gray-500 transition-colors bg-white border border-gray-200 rounded-full h-11 w-11 hover:bg-gray-100 hover:text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
                title="Notifications"
            >
                {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-error-500 px-1 text-[10px] font-bold text-white">
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
                <svg className="fill-current" width="20" height="20" viewBox="0 0 20 20">
                    <path
                        fillRule="evenodd"
                        clipRule="evenodd"
                        d="M10.75 2.29248C10.75 1.87827 10.4143 1.54248 10 1.54248C9.58583 1.54248 9.25004 1.87827 9.25004 2.29248V2.83613C6.08266 3.20733 3.62504 5.9004 3.62504 9.16748V14.4591H3.33337C2.91916 14.4591 2.58337 14.7949 2.58337 15.2091C2.58337 15.6234 2.91916 15.9591 3.33337 15.9591H4.37504H15.625H16.6667C17.0809 15.9591 17.4167 15.6234 17.4167 15.2091C17.4167 14.7949 17.0809 14.4591 16.6667 14.4591H16.375V9.16748C16.375 5.9004 13.9174 3.20733 10.75 2.83613V2.29248ZM14.875 14.4591V9.16748C14.875 6.47509 12.6924 4.29248 10 4.29248C7.30765 4.29248 5.12504 6.47509 5.12504 9.16748V14.4591H14.875ZM8.00004 17.7085C8.00004 18.1228 8.33583 18.4585 8.75004 18.4585H11.25C11.6643 18.4585 12 18.1228 12 17.7085C12 17.2943 11.6643 16.9585 11.25 16.9585H8.75004C8.33583 16.9585 8.00004 17.2943 8.00004 17.7085Z"
                    />
                </svg>
            </button>

            {isOpen && (
                <div className="absolute right-0 mt-3 w-80 sm:w-96 rounded-2xl border border-gray-200 bg-white p-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-dark z-50">
                    <div className="flex items-center justify-between pb-3 mb-2 border-b border-gray-100 dark:border-gray-800">
                        <h5 className="text-base font-semibold text-gray-800 dark:text-gray-200">
                            Notifications {unreadCount > 0 && `(${unreadCount})`}
                        </h5>
                        <div className="flex items-center gap-2 text-xs">
                            {unreadCount > 0 && (
                                <button onClick={handleMarkAllRead} className="text-brand-500 hover:underline font-medium">
                                    Mark all read
                                </button>
                            )}
                            <button onClick={handleClearRead} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                                Clear read
                            </button>
                        </div>
                    </div>

                    <div className="max-h-96 overflow-y-auto custom-scrollbar space-y-1">
                        {items.length === 0 ? (
                            <p className="py-8 text-center text-sm text-gray-400">No notifications yet.</p>
                        ) : (
                            items.map((n) => (
                                <div
                                    key={n.id}
                                    onClick={() => handleMarkRead(n.id, n.link)}
                                    className={`group flex items-start gap-3 p-2.5 rounded-xl cursor-pointer transition-colors ${
                                        n.is_read
                                            ? 'hover:bg-gray-50 dark:hover:bg-white/5 opacity-75'
                                            : 'bg-brand-50/50 dark:bg-brand-500/10 hover:bg-brand-50 dark:hover:bg-brand-500/20'
                                    }`}
                                >
                                    <div className="flex-shrink-0 w-9 h-9 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-base">
                                        {n.icon || '🔔'}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium text-gray-800 dark:text-white/90 truncate">
                                            {n.title}
                                        </p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">
                                            {n.message}
                                        </p>
                                        {n.created_at && (
                                            <p className="text-[11px] text-gray-400 mt-1">
                                                {new Date(n.created_at).toLocaleString()}
                                            </p>
                                        )}
                                    </div>
                                    <button
                                        onClick={(e) => handleDelete(e, n.id)}
                                        className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-error-500 p-1 text-xs"
                                        title="Delete"
                                    >
                                        ✕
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
