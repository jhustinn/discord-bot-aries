import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, usePage } from '@inertiajs/react';
import { useSidebar } from '../context/SidebarContext';
import { useLanguage } from '../context/LanguageContext';
import { NAV_ITEMS, NavItem, SIDEBAR_ICONS } from './navConfig';

const AppSidebar: React.FC = () => {
    const { isCollapsed, isMobileOpen, toggleSidebar, closeMobileSidebar } = useSidebar();
    const { t } = useLanguage();
    const { url, props } = usePage<{
        auth?: {
            user: {
                role?: string;
                role_label?: string;
                is_superadmin?: boolean;
                allowed_menus?: string[];
            } | null;
        };
        departemen?: { current: { code: string; name: string; brand_name?: string; logo_url?: string | null; primary_color?: string } | null };
        branding?: { brand_name: string; logo_url?: string | null; primary_color?: string };
        subscription?: { status: string; plan?: { name: string } } | null;
    }>();

    const currentPath = url.split('?')[0];
    const currentDep = props.departemen?.current;
    const branding = props.branding;
    const subInfo = props.subscription;
    const isSuperAdmin = !!props.auth?.user?.is_superadmin;
    const allowedMenus = props.auth?.user?.allowed_menus ?? [];

    const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
    const [hoveredItem, setHoveredItem] = useState<string | null>(null);
    const [tooltipTop, setTooltipTop] = useState(0);
    const [flyoutMenuId, setFlyoutMenuId] = useState<string | null>(null);
    const [flyoutTop, setFlyoutTop] = useState(0);
    const asideRef = useRef<HTMLElement>(null);

    const isActive = (path?: string) => {
        if (!path) return false;
        if (path === '/') return currentPath === '/';
        return currentPath === path || currentPath.startsWith(path + '/');
    };

    const canSee = (menuKey?: string) => {
        if (!menuKey) return true;
        if (isSuperAdmin) return true;
        return allowedMenus.includes(menuKey);
    };

    const visibleNavItems = NAV_ITEMS.filter((nav) => !nav.superAdminOnly || isSuperAdmin)
        .map((nav) => {
            if (nav.subItems) {
                return { ...nav, subItems: nav.subItems.filter((sub) => canSee(sub.menuKey)) };
            }
            return nav;
        })
        .filter((nav) => (nav.subItems ? nav.subItems.length > 0 : canSee(nav.menuKey)));

    const isGroupOpen = (group: NavItem) => {
        if (expandedGroups[group.id] !== undefined) {
            return expandedGroups[group.id];
        }
        return !!group.subItems?.some((c) => isActive(c.path));
    };

    const toggleGroup = (group: NavItem) => {
        const currentlyOpen = isGroupOpen(group);
        setExpandedGroups((prev) => ({ ...prev, [group.id]: !currentlyOpen }));
    };

    const flyoutGroup = flyoutMenuId
        ? visibleNavItems.find((item) => item.id === flyoutMenuId) || null
        : null;

    useEffect(() => {
        if (!isCollapsed) setFlyoutMenuId(null);
    }, [isCollapsed]);

    useEffect(() => {
        const onKeydown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setFlyoutMenuId(null);
        };
        const onDocClick = (e: MouseEvent) => {
            if (!flyoutMenuId) return;
            const target = e.target as Node;
            const flyoutEl = document.getElementById('sidebar-flyout');
            const insideAside = asideRef.current && asideRef.current.contains(target);
            const insideFlyout = flyoutEl && flyoutEl.contains(target);
            if (!insideAside && !insideFlyout) {
                setFlyoutMenuId(null);
            }
        };
        document.addEventListener('keydown', onKeydown);
        document.addEventListener('click', onDocClick, true);
        return () => {
            document.removeEventListener('keydown', onKeydown);
            document.removeEventListener('click', onDocClick, true);
        };
    }, [flyoutMenuId]);

    const handleMouseEnter = (name: string, e: React.MouseEvent<HTMLElement>) => {
        if (isCollapsed && !flyoutMenuId && !isMobileOpen) {
            const li = (e.currentTarget as HTMLElement).closest('li');
            if (li) {
                const rect = li.getBoundingClientRect();
                setTooltipTop(rect.top + rect.height / 2 - 12);
            }
            setHoveredItem(name);
        }
    };

    const handleGroupClick = (item: NavItem, e: React.MouseEvent<HTMLElement>) => {
        if (isCollapsed && !isMobileOpen) {
            const li = e.currentTarget.closest('li');
            if (li) {
                const rect = li.getBoundingClientRect();
                setFlyoutTop(Math.min(rect.top, window.innerHeight - 320));
            }
            setFlyoutMenuId((prev) => (prev === item.id ? null : item.id));
            setHoveredItem(null);
        } else {
            toggleGroup(item);
        }
    };

    const effectiveCollapsed = isCollapsed && !isMobileOpen;

    const itemClass = (active: boolean) =>
        `flex items-center rounded-lg transition-colors relative ${
            active
                ? 'bg-[#435ebe]/20 text-blue-300 font-semibold shadow-sm'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
        }`;

    const sidebarContent = (
        <aside
            ref={asideRef}
            className={`h-screen bg-[#0f172a] border-r border-slate-800 flex flex-col transition-all duration-300 relative shrink-0 ${
                effectiveCollapsed ? 'w-16' : 'w-64'
            }`}
        >
            {/* Header: Logo + Collapse Toggle */}
            <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800/80 shrink-0">
                <Link href="/" prefetch cacheFor="30s" onClick={closeMobileSidebar} className="flex items-center min-w-0">
                    {branding?.logo_url ? (
                        <img
                            src={branding.logo_url}
                            alt={branding.brand_name || 'Logo'}
                            className="h-8 w-8 rounded-lg object-cover shrink-0 shadow-sm bg-white/10 ring-1 ring-white/15"
                        />
                    ) : (
                        <div
                            className="h-8 w-8 rounded-lg text-white font-bold flex items-center justify-center shrink-0 shadow-sm text-sm"
                            style={{ backgroundColor: branding?.primary_color || '#435ebe' }}
                        >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                            </svg>
                        </div>
                    )}
                    {!effectiveCollapsed && (
                        <div className="ml-3 min-w-0">
                            <span className="font-semibold text-white whitespace-nowrap block text-sm leading-tight truncate">
                                {branding?.brand_name || `${currentDep?.code || 'ARIES'} Command`}
                            </span>
                            <span className="text-[11px] text-slate-400 block truncate">
                                {isSuperAdmin
                                    ? 'Super Admin'
                                    : subInfo?.plan?.name
                                    ? `${currentDep?.name || 'Client'} • ${subInfo.plan.name}`
                                    : currentDep?.name || 'Admin Panel'}
                            </span>
                        </div>
                    )}
                </Link>

                {/* Desktop Collapse Toggle */}
                <button
                    type="button"
                    onClick={toggleSidebar}
                    className="hidden md:flex p-1.5 text-slate-400 hover:text-white hover:bg-white/5 rounded-md transition-colors shrink-0"
                    title={effectiveCollapsed ? t('nav.expand') : t('nav.collapse')}
                >
                    <svg
                        className={`w-4 h-4 transition-transform duration-300 ${effectiveCollapsed ? 'rotate-180' : ''}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={1.5}
                    >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
                    </svg>
                </button>

                {/* Mobile Close Button */}
                <button
                    type="button"
                    onClick={closeMobileSidebar}
                    className="md:hidden p-1.5 text-slate-400 hover:text-white hover:bg-white/5 rounded-md transition-colors shrink-0"
                    aria-label="Tutup Menu"
                >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
            </div>

            {/* Menu List */}
            <nav className="flex-1 py-4 overflow-y-auto overflow-x-hidden custom-scrollbar">
                <ul className="space-y-1 px-2">
                    {visibleNavItems.map((item) => {
                        const iconPath = SIDEBAR_ICONS[item.icon] || SIDEBAR_ICONS.home;

                        if (item.subItems) {
                            const expanded = isGroupOpen(item);
                            const hasActiveChild = item.subItems.some((c) => isActive(c.path));
                            const groupLabel = t(item.labelKey);

                            return (
                                <li key={item.id} className="relative">
                                    <button
                                        type="button"
                                        onClick={(e) => handleGroupClick(item, e)}
                                        onMouseEnter={(e) => handleMouseEnter(groupLabel, e)}
                                        onMouseLeave={() => setHoveredItem(null)}
                                        className={`w-full relative flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                                            hasActiveChild
                                                ? 'text-blue-300 bg-white/5'
                                                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                                        } ${effectiveCollapsed ? 'justify-center' : ''}`}
                                    >
                                        <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d={iconPath} />
                                        </svg>
                                        {!effectiveCollapsed && (
                                            <>
                                                <span className="ml-3 flex-1 text-left truncate">{groupLabel}</span>
                                                <svg
                                                    className={`w-4 h-4 transition-transform duration-200 shrink-0 ${expanded ? 'rotate-180' : ''}`}
                                                    fill="none"
                                                    viewBox="0 0 24 24"
                                                    stroke="currentColor"
                                                    strokeWidth={1.5}
                                                >
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                                </svg>
                                            </>
                                        )}
                                    </button>

                                    {!effectiveCollapsed && expanded && (
                                        <ul className="mt-1 space-y-1">
                                            {item.subItems.map((child) => {
                                                const active = isActive(child.path);
                                                return (
                                                    <li key={child.id}>
                                                        <Link
                                                            href={child.path}
                                                            prefetch
                                                            cacheFor="30s"
                                                            onClick={closeMobileSidebar}
                                                            className={`px-3 py-2 text-sm pl-8 ${itemClass(active)}`}
                                                        >
                                                            <span className="flex items-center gap-2 min-w-0 flex-1">
                                                                <span
                                                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                                                        active ? 'bg-blue-400' : 'bg-slate-500'
                                                                    }`}
                                                                />
                                                                <span className="truncate">{t(child.labelKey)}</span>
                                                            </span>
                                                            {child.badge && (
                                                                <span className="ml-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-[#435ebe]/30 text-blue-300 shrink-0">
                                                                    {child.badge}
                                                                </span>
                                                            )}
                                                        </Link>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </li>
                            );
                        }

                        const active = isActive(item.path);
                        const itemLabel = t(item.labelKey);
                        return (
                            <li key={item.id}>
                                <div className="relative">
                                    <Link
                                        href={item.path || '#'}
                                        prefetch
                                        cacheFor="30s"
                                        onClick={closeMobileSidebar}
                                        onMouseEnter={(e) => handleMouseEnter(itemLabel, e)}
                                        onMouseLeave={() => setHoveredItem(null)}
                                        className={`px-3 py-2.5 text-sm ${itemClass(active)} ${
                                            effectiveCollapsed ? 'justify-center' : ''
                                        }`}
                                    >
                                        {active && (
                                            <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r bg-blue-400" />
                                        )}
                                        <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d={iconPath} />
                                        </svg>
                                        {!effectiveCollapsed && <span className="ml-3 truncate">{itemLabel}</span>}
                                    </Link>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </nav>

            {/* Footer Compact Status */}
            {!effectiveCollapsed && (
                <div className="px-4 py-3 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between shrink-0">
                    <span className="truncate">{currentDep?.name || 'ARIES Clan'}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-blue-300 font-semibold uppercase text-[10px]">
                        {isSuperAdmin ? 'SUPER' : 'ADMIN'}
                    </span>
                </div>
            )}
        </aside>
    );

    return (
        <>
            {/* Desktop Sidebar */}
            <div className="hidden md:flex shrink-0">{sidebarContent}</div>

            {/* Mobile Drawer Sidebar */}
            {isMobileOpen && (
                <div className="fixed inset-0 z-50 flex md:hidden">
                    <div className="fixed inset-0 bg-black/50" onClick={closeMobileSidebar} />
                    <div className="relative z-10 flex">{sidebarContent}</div>
                </div>
            )}

            {/* Collapsed Flyout Menu (Teleported to body like SpotV3) */}
            {typeof document !== 'undefined' &&
                effectiveCollapsed &&
                flyoutGroup &&
                flyoutGroup.subItems &&
                createPortal(
                    <>
                        <div className="fixed inset-0 z-40" onClick={() => setFlyoutMenuId(null)} />
                        <div
                            id="sidebar-flyout"
                            className="fixed z-50 w-56 bg-[#0f172a] border border-slate-700 rounded-lg shadow-2xl py-2"
                            style={{ left: '68px', top: `${flyoutTop}px` }}
                        >
                            <div className="px-3 py-2 border-b border-slate-700/60 flex items-center gap-2">
                                <svg className="w-4 h-4 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d={SIDEBAR_ICONS[flyoutGroup.icon] || SIDEBAR_ICONS.home} />
                                </svg>
                                <span className="text-xs font-semibold text-white truncate">{t(flyoutGroup.labelKey)}</span>
                            </div>
                            <ul className="py-1 max-h-80 overflow-y-auto">
                                {flyoutGroup.subItems.map((child) => {
                                    const active = isActive(child.path);
                                    return (
                                        <li key={child.id}>
                                            <Link
                                                href={child.path}
                                                prefetch
                                                cacheFor="30s"
                                                onClick={() => setFlyoutMenuId(null)}
                                                className={`flex items-center gap-2 px-3 py-2 text-sm transition-colors ${
                                                    active
                                                        ? 'text-blue-300 bg-[#435ebe]/15 font-semibold'
                                                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                                                }`}
                                            >
                                                <span
                                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                                        active ? 'bg-blue-400' : 'bg-slate-500'
                                                    }`}
                                                />
                                                <span className="truncate">{t(child.labelKey)}</span>
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    </>,
                    document.body
                )}

            {/* Collapsed Tooltip */}
            {typeof document !== 'undefined' &&
                effectiveCollapsed &&
                hoveredItem &&
                createPortal(
                    <div
                        className="fixed bg-slate-800 text-white text-xs font-medium rounded-md px-2.5 py-1.5 whitespace-nowrap z-[9999] shadow-lg pointer-events-none"
                        style={{ left: '68px', top: `${tooltipTop}px` }}
                    >
                        {hoveredItem}
                    </div>,
                    document.body
                )}
        </>
    );
};

export default AppSidebar;
