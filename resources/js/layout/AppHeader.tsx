import React, { useState, useRef, useEffect } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { useSidebar } from '../context/SidebarContext';
import { ThemeToggleButton } from '../components/common/ThemeToggleButton';
import NotificationDropdown from '../components/header/NotificationDropdown';
import UserDropdown from '../components/header/UserDropdown';

interface DepartemenOption {
    global_departemen_id: string;
    code: string;
    name: string;
    clan_tag?: string | null;
    is_default: boolean;
}

const AppHeader: React.FC = () => {
    const { isMobileOpen, toggleSidebar, toggleMobileSidebar } = useSidebar();
    const { props } = usePage<{
        departemen?: {
            can_switch: boolean;
            current: DepartemenOption | null;
            list: DepartemenOption[];
        };
    }>();

    const canSwitch = !!props.departemen?.can_switch;
    const currentDep = props.departemen?.current;
    const depList = props.departemen?.list ?? [];
    const [depOpen, setDepOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setDepOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    const handleToggle = () => {
        if (window.innerWidth >= 1024) {
            toggleSidebar();
        } else {
            toggleMobileSidebar();
        }
    };

    const switchClient = (id: string) => {
        setDepOpen(false);
        if (!canSwitch || id === currentDep?.global_departemen_id) return;
        router.post('/departemen/switch', { global_departemen_id: id }, { preserveScroll: false });
    };

    return (
        <header className="sticky top-0 flex w-full bg-white border-gray-200 z-40 dark:border-gray-800 dark:bg-gray-900 lg:border-b">
            <div className="flex items-center justify-between w-full px-4 py-3 lg:px-6">
                <div className="flex items-center gap-3">
                    <button
                        className="flex items-center justify-center w-10 h-10 text-gray-500 border border-gray-200 rounded-lg dark:border-gray-800 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                        onClick={handleToggle}
                        aria-label="Toggle Sidebar"
                    >
                        {isMobileOpen ? (
                            <span className="text-lg font-bold">✕</span>
                        ) : (
                            <svg width="16" height="12" viewBox="0 0 16 12" fill="none">
                                <path
                                    fillRule="evenodd"
                                    clipRule="evenodd"
                                    d="M0.583252 1C0.583252 0.585788 0.919038 0.25 1.33325 0.25H14.6666C15.0808 0.25 15.4166 0.585786 15.4166 1C15.4166 1.41421 15.0808 1.75 14.6666 1.75L1.33325 1.75C0.919038 1.75 0.583252 1.41422 0.583252 1ZM0.583252 11C0.583252 10.5858 0.919038 10.25 1.33325 10.25L14.6666 10.25C15.0808 10.25 15.4166 10.5858 15.4166 11C15.4166 11.4142 15.0808 11.75 14.6666 11.75L1.33325 11.75C0.919038 11.75 0.583252 11.4142 0.583252 11ZM1.33325 5.25C0.919038 5.25 0.583252 5.58579 0.583252 6C0.583252 6.41421 0.919038 6.75 1.33325 6.75L7.99992 6.75C8.41413 6.75 8.74992 6.41421 8.74992 6C8.74992 5.58579 8.41413 5.25 7.99992 5.25L1.33325 5.25Z"
                                    fill="currentColor"
                                />
                            </svg>
                        )}
                    </button>

                    <Link href="/" className="lg:hidden font-bold text-gray-900 dark:text-white">
                        ⚡ {currentDep?.code || 'ARIES'} Admin
                    </Link>

                    {/* Client / Departemen Indicator: Switcher for Super Admin, Locked Badge for Admin */}
                    {currentDep &&
                        (canSwitch ? (
                            <div className="relative" ref={dropdownRef}>
                                <button
                                    type="button"
                                    onClick={() => setDepOpen((v) => !v)}
                                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/80 hover:bg-gray-100 dark:hover:bg-gray-800 text-xs font-semibold text-gray-800 dark:text-gray-100 transition-colors"
                                >
                                    <span className="inline-block w-2 h-2 rounded-full bg-brand-500" />
                                    <span className="text-gray-400 hidden sm:inline">Client:</span>
                                    <span>{currentDep.name}</span>
                                    <span className="px-1.5 py-0.5 rounded bg-brand-500/15 text-brand-600 dark:text-brand-400 text-[10px]">
                                        {currentDep.code}
                                    </span>
                                    <span className="text-gray-400 text-[10px]">▾</span>
                                </button>

                                {depOpen && (
                                    <div className="absolute left-0 mt-2 w-64 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-lg py-1.5 z-50">
                                        <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                                            Switch Client (Super Admin)
                                        </p>
                                        {depList.map((dep) => {
                                            const selected =
                                                dep.global_departemen_id === currentDep.global_departemen_id;
                                            return (
                                                <button
                                                    key={dep.global_departemen_id}
                                                    type="button"
                                                    onClick={() => switchClient(dep.global_departemen_id)}
                                                    className={`w-full px-3 py-2 text-left flex items-center justify-between text-xs hover:bg-gray-50 dark:hover:bg-gray-800 ${
                                                        selected
                                                            ? 'text-brand-600 dark:text-brand-400 font-semibold bg-brand-500/5'
                                                            : 'text-gray-700 dark:text-gray-200'
                                                    }`}
                                                >
                                                    <span>{dep.name}</span>
                                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800">
                                                        {dep.code}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                        <div className="my-1 border-t border-gray-100 dark:border-gray-800" />
                                        <Link
                                            href="/departemen"
                                            onClick={() => setDepOpen(false)}
                                            className="block px-3 py-2 text-xs font-medium text-brand-600 dark:text-brand-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                                        >
                                            ⚙ Kelola Clients / Departemen →
                                        </Link>
                                        <Link
                                            href="/admin-users"
                                            onClick={() => setDepOpen(false)}
                                            className="block px-3 py-2 text-xs font-medium text-brand-600 dark:text-brand-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                                        >
                                            👑 Kelola Admin &amp; RBAC →
                                        </Link>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div
                                className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 text-xs font-semibold text-gray-700 dark:text-gray-200"
                                title="Akun Anda terkunci pada departemen ini"
                            >
                                <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />
                                <span className="text-gray-400 hidden sm:inline">Departemen:</span>
                                <span>{currentDep.name}</span>
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px]">
                                    {currentDep.code}
                                </span>
                            </div>
                        ))}
                </div>

                <div className="flex items-center gap-3">
                    <ThemeToggleButton />
                    <NotificationDropdown />
                    <UserDropdown />
                </div>
            </div>
        </header>
    );
};

export default AppHeader;
