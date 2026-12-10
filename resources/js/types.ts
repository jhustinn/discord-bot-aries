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

export interface SharedPageProps {
    locale?: 'id' | 'en';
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
