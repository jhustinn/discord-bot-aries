export interface SubNavItem {
    id: string;
    name: string;
    labelKey: string;
    path: string;
    menuKey: string;
    badge?: string;
}

export interface NavItem {
    id: string;
    name: string;
    labelKey: string;
    icon: string;
    path?: string;
    menuKey?: string;
    superAdminOnly?: boolean;
    subItems?: SubNavItem[];
}

export const SIDEBAR_ICONS: Record<string, string> = {
    home: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
    building: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
    grid: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z',
    discord: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    shield: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
    creditCard: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z',
    cog: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z',
};

export const NAV_ITEMS: NavItem[] = [
    {
        id: 'dashboard-home',
        icon: 'home',
        name: 'Dashboard',
        labelKey: 'nav.dashboard',
        path: '/',
        menuKey: 'dashboard',
    },
    {
        id: 'global-control',
        icon: 'building',
        name: 'Global Control',
        labelKey: 'nav.globalControl',
        superAdminOnly: true,
        subItems: [
            { id: 'departemen', name: 'Clients / Departemen', labelKey: 'nav.departemen', path: '/departemen', menuKey: 'departemen', badge: 'global' },
            { id: 'subscriptions', name: 'Plans & Payments', labelKey: 'nav.subscriptions', path: '/subscriptions', menuKey: 'subscriptions', badge: 'SaaS' },
        ],
    },
    {
        id: 'access-ops',
        icon: 'grid',
        name: 'Administration',
        labelKey: 'nav.administration',
        subItems: [
            { id: 'users', name: 'Users', labelKey: 'nav.users', path: '/users', menuKey: 'users' },
            { id: 'roles', name: 'RBAC & Roles', labelKey: 'nav.roles', path: '/roles', menuKey: 'roles', badge: '1:1' },
            { id: 'tickets', name: 'Tickets & Logs', labelKey: 'nav.tickets', path: '/tickets', menuKey: 'tickets' },
        ],
    },
    {
        id: 'discord',
        icon: 'discord',
        name: 'Discord',
        labelKey: 'nav.discord',
        subItems: [
            { id: 'bot-monitor', name: 'Bot Studio & Monitor', labelKey: 'nav.botMonitor', path: '/bot-monitor', menuKey: 'bot-monitor', badge: 'live' },
            { id: 'discord-logs', name: 'Server Activity', labelKey: 'nav.discordLogs', path: '/discord/logs', menuKey: 'discord-logs', badge: 'live' },
            { id: 'discord-hooks', name: 'Event Hooks & Webhooks', labelKey: 'nav.discordHooks', path: '/discord/hooks', menuKey: 'discord-hooks', badge: 'auto' },
            { id: 'discord-members', name: 'Discord Members', labelKey: 'nav.discordMembers', path: '/discord/members', menuKey: 'discord-members' },
            { id: 'channels', name: 'Channels & Chat', labelKey: 'nav.channels', path: '/channels', menuKey: 'channels' },
        ],
    },
    {
        id: 'clan-ops',
        icon: 'shield',
        name: 'Clan Operations',
        labelKey: 'nav.clanOps',
        subItems: [
            { id: 'members', name: 'Clan Members', labelKey: 'nav.clanMembers', path: '/members', menuKey: 'members' },
            { id: 'ships', name: 'Master Ships', labelKey: 'nav.ships', path: '/ships', menuKey: 'ships' },
            { id: 'records', name: 'Clan Records', labelKey: 'nav.records', path: '/records', menuKey: 'records' },
            { id: 'teams', name: 'Teams', labelKey: 'nav.teams', path: '/teams', menuKey: 'teams' },
            { id: 'wars', name: 'Clan Wars', labelKey: 'nav.wars', path: '/wars', menuKey: 'wars' },
            { id: 'seasons', name: 'Seasons & Ranks', labelKey: 'nav.seasons', path: '/seasons', menuKey: 'seasons' },
        ],
    },
    {
        id: 'billing',
        icon: 'creditCard',
        name: 'Billing & Plan',
        labelKey: 'nav.billing',
        path: '/billing',
        menuKey: 'billing',
    },
    {
        id: 'settings',
        icon: 'cog',
        name: 'Settings',
        labelKey: 'nav.settings',
        path: '/settings',
        menuKey: 'settings',
    },
];
