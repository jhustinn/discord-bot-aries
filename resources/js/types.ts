export interface AuthUser {
    id: number;
    name: string;
    email: string;
    role: string;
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
