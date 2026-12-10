import React, { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    ChevronDownIcon,
    GridIcon,
    HorizontaLDots,
    PlugInIcon,
    UserCircleIcon,
} from '../icons';
import { useSidebar } from '../context/SidebarContext';

type SubNavItem = {
    name: string;
    path: string;
    menuKey: string;
    badge?: string;
};

type NavItem = {
    name: string;
    icon: React.ReactNode;
    path?: string;
    menuKey?: string;
    superAdminOnly?: boolean;
    subItems?: SubNavItem[];
};

const navItems: NavItem[] = [
    {
        icon: <PlugInIcon />,
        name: 'Global Control',
        superAdminOnly: true,
        subItems: [
            { name: 'Clients / Departemen', path: '/departemen', menuKey: 'departemen', badge: 'global' },
        ],
    },
    {
        icon: <GridIcon />,
        name: 'Dashboard',
        subItems: [
            { name: 'Overview', path: '/', menuKey: 'dashboard' },
            { name: 'Users', path: '/users', menuKey: 'users' },
            { name: 'RBAC & Roles', path: '/roles', menuKey: 'roles', badge: '1:1' },
            { name: 'Tickets & Logs', path: '/tickets', menuKey: 'tickets' },
        ],
    },
    {
        icon: <PlugInIcon />,
        name: 'Discord',
        subItems: [
            { name: 'Bot Monitor', path: '/bot-monitor', menuKey: 'bot-monitor', badge: 'live' },
            { name: 'Discord Members', path: '/discord/members', menuKey: 'discord-members' },
            { name: 'Channels & Chat', path: '/channels', menuKey: 'channels' },
        ],
    },
    {
        icon: <UserCircleIcon />,
        name: 'Clan Operations',
        subItems: [
            { name: 'Clan Members', path: '/members', menuKey: 'members' },
            { name: 'Master Ships', path: '/ships', menuKey: 'ships' },
            { name: 'Clan Records', path: '/records', menuKey: 'records' },
            { name: 'Teams', path: '/teams', menuKey: 'teams' },
            { name: 'Clan Wars', path: '/wars', menuKey: 'wars' },
            { name: 'Seasons & Ranks', path: '/seasons', menuKey: 'seasons' },
        ],
    },
    {
        icon: <PlugInIcon />,
        name: 'Settings',
        path: '/settings',
        menuKey: 'settings',
    },
];

const AppSidebar: React.FC = () => {
    const { isExpanded, isMobileOpen, isHovered, setIsHovered, toggleMobileSidebar } = useSidebar();
    const { url, props } = usePage<{
        auth?: {
            user: {
                role?: string;
                role_label?: string;
                is_superadmin?: boolean;
                allowed_menus?: string[];
            } | null;
        };
        departemen?: { current: { code: string; name: string } | null };
    }>();

    const currentPath = url.split('?')[0];
    const currentDep = props.departemen?.current;
    const isSuperAdmin = !!props.auth?.user?.is_superadmin;
    const allowedMenus = props.auth?.user?.allowed_menus ?? [];
    const roleLabel = props.auth?.user?.role_label ?? 'Admin';

    const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
        'Global Control': true,
        Dashboard: true,
        Discord: true,
        'Clan Operations': true,
    });

    const isActive = (path: string) => currentPath === path;
    const expanded = isExpanded || isHovered || isMobileOpen;

    const canSee = (menuKey?: string) => {
        if (!menuKey) return true;
        if (isSuperAdmin) return true;
        return allowedMenus.includes(menuKey);
    };

    const visibleNavItems = navItems
        .filter((nav) => !nav.superAdminOnly || isSuperAdmin)
        .map((nav) => {
            if (nav.subItems) {
                const filteredSubs = nav.subItems.filter((sub) => canSee(sub.menuKey));
                return { ...nav, subItems: filteredSubs };
            }
            return nav;
        })
        .filter((nav) => (nav.subItems ? nav.subItems.length > 0 : canSee(nav.menuKey)));

    return (
        <aside
            className={`fixed mt-16 flex flex-col lg:mt-0 top-0 px-5 left-0 bg-white dark:bg-gray-900 dark:border-gray-800 text-gray-900 h-screen transition-all duration-300 ease-in-out z-50 border-r border-gray-200 ${
                expanded ? 'w-[290px]' : 'w-[90px]'
            } ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}
            onMouseEnter={() => !isExpanded && setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            <div className={`py-7 flex ${!expanded ? 'lg:justify-center' : 'justify-start'}`}>
                <Link href="/" className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-brand-500 text-white font-bold flex items-center justify-center shadow-sm">
                        ⚡
                    </div>
                    {expanded && (
                        <div>
                            <p className="text-base font-bold text-gray-900 dark:text-white leading-tight">
                                {currentDep?.code || 'ARIES'} Admin
                            </p>
                            <p className="text-[11px] text-gray-400">
                                {isSuperAdmin ? 'Super Admin • All Clients' : `${roleLabel} • ${currentDep?.code || ''}`}
                            </p>
                        </div>
                    )}
                </Link>
            </div>

            <div className="flex-1 flex flex-col overflow-y-auto duration-300 ease-linear no-scrollbar">
                <nav className="mb-6">
                    <h2 className={`mb-4 text-xs uppercase flex leading-[20px] text-gray-400 ${!expanded ? 'lg:justify-center' : 'justify-start'}`}>
                        {expanded ? 'Navigation' : <HorizontaLDots className="size-6" />}
                    </h2>
                    <ul className="flex flex-col gap-2">
                        {visibleNavItems.map((nav) => {
                            const isOpen = !!openMenus[nav.name];
                            const hasActiveChild = nav.subItems?.some((s) => isActive(s.path));

                            return (
                                <li key={nav.name}>
                                    {nav.subItems ? (
                                        <>
                                            <button
                                                onClick={() => setOpenMenus((prev) => ({ ...prev, [nav.name]: !prev[nav.name] }))}
                                                className={`menu-item group ${
                                                    hasActiveChild ? 'menu-item-active' : 'menu-item-inactive'
                                                } ${!expanded ? 'lg:justify-center' : 'lg:justify-start'}`}
                                            >
                                                <span className={`menu-item-icon-size ${hasActiveChild ? 'menu-item-icon-active' : 'menu-item-icon-inactive'}`}>
                                                    {nav.icon}
                                                </span>
                                                {expanded && <span className="menu-item-text">{nav.name}</span>}
                                                {expanded && (
                                                    <ChevronDownIcon
                                                        className={`ml-auto w-5 h-5 transition-transform duration-200 ${
                                                            isOpen ? 'rotate-180 text-brand-500' : ''
                                                        }`}
                                                    />
                                                )}
                                            </button>
                                            {expanded && isOpen && (
                                                <ul className="mt-1.5 space-y-1 ml-9">
                                                    {nav.subItems.map((sub) => (
                                                        <li key={sub.path}>
                                                            <Link
                                                                href={sub.path}
                                                                onClick={() => isMobileOpen && toggleMobileSidebar()}
                                                                className={`menu-dropdown-item ${
                                                                    isActive(sub.path)
                                                                        ? 'menu-dropdown-item-active'
                                                                        : 'menu-dropdown-item-inactive'
                                                                }`}
                                                            >
                                                                <span>{sub.name}</span>
                                                                {sub.badge && (
                                                                    <span
                                                                        className={`ml-auto menu-dropdown-badge ${
                                                                            isActive(sub.path)
                                                                                ? 'menu-dropdown-badge-active'
                                                                                : 'menu-dropdown-badge-inactive'
                                                                        }`}
                                                                    >
                                                                        {sub.badge}
                                                                    </span>
                                                                )}
                                                            </Link>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </>
                                    ) : (
                                        <Link
                                            href={nav.path!}
                                            onClick={() => isMobileOpen && toggleMobileSidebar()}
                                            className={`menu-item group ${
                                                isActive(nav.path!) ? 'menu-item-active' : 'menu-item-inactive'
                                            }`}
                                        >
                                            <span className={`menu-item-icon-size ${isActive(nav.path!) ? 'menu-item-icon-active' : 'menu-item-icon-inactive'}`}>
                                                {nav.icon}
                                            </span>
                                            {expanded && <span className="menu-item-text">{nav.name}</span>}
                                        </Link>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </nav>

                {expanded && (
                    <div className="mt-auto mb-6 p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-gray-800 dark:text-white truncate">
                                {currentDep?.name || 'ARIES Clan'}
                            </p>
                            <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    isSuperAdmin
                                        ? 'bg-brand-500/15 text-brand-600 dark:text-brand-400'
                                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                }`}
                            >
                                {isSuperAdmin ? 'SUPER' : 'ADMIN'}
                            </span>
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 mb-3">
                            {isSuperAdmin ? 'Akses semua departemen' : 'Akses khusus departemen ini'}
                        </p>
                        <button
                            onClick={() => router.post('/logout')}
                            className="w-full py-2 px-3 rounded-lg bg-error-500 hover:bg-error-600 text-white text-xs font-semibold transition-colors"
                        >
                            Sign Out
                        </button>
                    </div>
                )}
            </div>
        </aside>
    );
};

export default AppSidebar;
