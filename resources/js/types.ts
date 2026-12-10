export interface AuthUser {
    id: number;
    name: string;
    email: string;
    role: string;
    role_label?: string;
    is_superadmin?: boolean;
    global_departemen_id?: string | null;
    allowed_menus?: string[];
}

export interface AppNotification {
    id: string;
    type: string;
    title: string;
    message: string;
    link?: string | null;
    icon?: string | null;
    is_read: boolean;
    meta?: Record<string, any> | null;
    created_at?: string | null;
}

export interface BrandingInfo {
    brand_name: string;
    name: string;
    code: string;
    logo_url?: string | null;
    favicon_url?: string | null;
    primary_color: string;
    footer_text?: string | null;
    support_contact?: string | null;
}

export interface SubscriptionSummary {
    id: string;
    status: 'trial' | 'active' | 'grace_period' | 'expired' | 'suspended';
    raw_status: string;
    billing_cycle: string;
    starts_at?: string | null;
    expires_at?: string | null;
    grace_ends_at?: string | null;
    days_remaining?: number | null;
    grace_days_remaining?: number | null;
    is_active: boolean;
    is_trial: boolean;
    is_grace_period: boolean;
    is_expired: boolean;
    is_suspended: boolean;
    is_locked: boolean;
    is_expiring_soon: boolean;
    is_lifetime: boolean;
    plan: {
        id: string;
        code: string;
        name: string;
        badge_text?: string | null;
        grace_days: number;
        price_monthly_usd: number;
        price_yearly_usd: number;
        price_monthly_idr: number;
        price_yearly_idr: number;
    };
    features: string[];
    allowed_menus: string[];
    limits: {
        max_bots: number;
        max_servers: number;
        max_users: number;
        max_clan_members: number;
        max_custom_commands: number;
    };
    usage?: {
        bots: number;
        servers: number;
        users: number;
        clan_members: number;
        custom_commands: number;
    };
    custom_overrides?: Record<string, any>;
    notes?: string | null;
}

export interface SharedPageProps {
    locale?: 'id' | 'en';
    branding?: BrandingInfo;
    subscription?: SubscriptionSummary | null;
    auth: {
        user: AuthUser | null;
    };
    notifications: {
        items: AppNotification[];
        unread_count: number;
    };
    flash: {
        success?: string | null;
        error?: string | null;
    };
    [key: string]: any;
}
