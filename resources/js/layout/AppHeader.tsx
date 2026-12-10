import React, { useState, useRef, useEffect } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { useSidebar } from '../context/SidebarContext';
import { useLanguage } from '../context/LanguageContext';
import { ThemeToggleButton } from '../components/common/ThemeToggleButton';
import LanguageSwitcher from '../components/common/LanguageSwitcher';
import NotificationDropdown from '../components/header/NotificationDropdown';
import UserDropdown from '../components/header/UserDropdown';

interface DepartemenOption {
    global_departemen_id: string;
    code: string;
    name: string;
    clan_tag?: string | null;
    is_default: boolean;
}

interface AppHeaderProps {
    title?: string;
}

const AppHeader: React.FC<AppHeaderProps> = ({ title }) => {
    const { toggleMobileSidebar } = useSidebar();
    const { t } = useLanguage();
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

    const switchClient = (id: string) => {
        setDepOpen(false);
        if (!canSwitch || id === currentDep?.global_departemen_id) return;
        router.post('/departemen/switch', { global_departemen_id: id }, { preserveScroll: false });
    };

    return (
        <header className="h-16 shrink-0 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between px-4 md:px-6 z-20">
            {/* Left: Mobile Menu + Page Title + Client Switcher */}
            <div className="flex items-center gap-3 min-w-0">
                <button
                    type="button"
                    onClick={toggleMobileSidebar}
                    className="md:hidden p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                    aria-label="Menu"
                >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                </button>

                <h1 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white truncate">
                    {title || t('nav.dashboard')}
                </h1>

                {/* Client / Departemen Switcher */}
                {currentDep &&
                    (canSwitch ? (
                        <div className="relative hidden sm:block" ref={dropdownRef}>
                            <button
                                type="button"
                                onClick={() => setDepOpen((v) => !v)}
                                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700/80 text-xs font-medium text-gray-700 dark:text-gray-200 transition-colors"
                            >
                                <span className="inline-block w-2 h-2 rounded-full bg-[#435ebe]" />
                                <span className="truncate max-w-[140px]">{currentDep.name}</span>
                                <span className="px-1.5 py-0.5 rounded bg-[#435ebe]/10 text-[#435ebe] dark:bg-[#435ebe]/25 dark:text-blue-300 text-[10px] font-semibold">
                                    {currentDep.code}
                                </span>
                                <svg
                                    className={`w-3.5 h-3.5 text-gray-400 transition-transform ${depOpen ? 'rotate-180' : ''}`}
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth={1.5}
                                >
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                </svg>
                            </button>

                            {depOpen && (
                                <div className="absolute left-0 mt-2 w-64 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-lg py-1.5 z-50">
                                    <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                                        {t('header.switchClient')}
                                    </p>
                                    {depList.map((dep) => {
                                        const selected =
                                            dep.global_departemen_id === currentDep.global_departemen_id;
                                        return (
                                            <button
                                                key={dep.global_departemen_id}
                                                type="button"
                                                onClick={() => switchClient(dep.global_departemen_id)}
                                                className={`w-full px-3 py-2 text-left flex items-center justify-between text-xs transition-colors ${
                                                    selected
                                                        ? 'text-[#435ebe] dark:text-blue-300 font-semibold bg-[#435ebe]/10'
                                                        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800'
                                                }`}
                                            >
                                                <span className="truncate">{dep.name}</span>
                                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                                                    {dep.code}
                                                </span>
                                            </button>
                                        );
                                    })}
                                    <div className="my-1 border-t border-gray-100 dark:border-gray-800" />
                                    <Link
                                        href="/departemen"
                                        onClick={() => setDepOpen(false)}
                                        className="block px-3 py-2 text-xs font-medium text-[#435ebe] dark:text-blue-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                                    >
                                        {t('header.manageClients')}
                                    </Link>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div
                            className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-300"
                            title={t('header.lockedDeptTooltip')}
                        >
                            <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />
                            <span>{currentDep.name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[10px] font-semibold">
                                {currentDep.code}
                            </span>
                        </div>
                    ))}
            </div>

            {/* Right: Language Switcher, Notifications, Theme Toggle, User Menu */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                <LanguageSwitcher />
                <NotificationDropdown />
                <ThemeToggleButton />
                <UserDropdown />
            </div>
        </header>
    );
};

export default AppHeader;
