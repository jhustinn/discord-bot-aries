import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { router } from '@inertiajs/react';
import { Locale, translations } from '../i18n/translations';

interface LanguageContextType {
    locale: Locale;
    setLocale: (next: Locale) => void;
    t: (key: string, params?: Record<string, string | number>) => string;
    tr: (idText: string, enText: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const normalizeLocale = (val: unknown): Locale => (val === 'en' ? 'en' : 'id');

export const LanguageProvider: React.FC<{
    initialLocale?: string;
    children: React.ReactNode;
}> = ({ initialLocale, children }) => {
    const [locale, setLocaleState] = useState<Locale>(() => {
        if (initialLocale === 'en' || initialLocale === 'id') {
            return initialLocale;
        }
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('app_locale');
            if (saved === 'en' || saved === 'id') return saved;
        }
        return 'id';
    });

    useEffect(() => {
        if (typeof document !== 'undefined') {
            document.documentElement.lang = locale;
        }
        if (typeof window !== 'undefined') {
            localStorage.setItem('app_locale', locale);
        }
    }, [locale]);

    // Sync locale whenever Inertia navigates and server returns updated shared locale
    useEffect(() => {
        const removeListener = router.on('success', (event) => {
            const serverLocale = (event.detail.page.props as Record<string, unknown>)?.locale;
            if (serverLocale === 'id' || serverLocale === 'en') {
                setLocaleState(serverLocale);
            }
        });
        return () => {
            removeListener();
        };
    }, []);

    const setLocale = useCallback((next: Locale) => {
        const clean = normalizeLocale(next);
        setLocaleState(clean);
        if (typeof window !== 'undefined') {
            localStorage.setItem('app_locale', clean);
            document.documentElement.lang = clean;
        }
        router.post(
            '/locale',
            { locale: clean },
            {
                preserveScroll: true,
                preserveState: true,
            }
        );
    }, []);

    const t = useCallback(
        (key: string, params?: Record<string, string | number>): string => {
            let text = translations[locale]?.[key] ?? translations.id[key] ?? key;
            if (params) {
                Object.entries(params).forEach(([k, v]) => {
                    text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
                });
            }
            return text;
        },
        [locale]
    );

    const tr = useCallback(
        (idText: string, enText: string): string => (locale === 'en' ? enText : idText),
        [locale]
    );

    return (
        <LanguageContext.Provider value={{ locale, setLocale, t, tr }}>
            {children}
        </LanguageContext.Provider>
    );
};

export const useLanguage = () => {
    const ctx = useContext(LanguageContext);
    if (!ctx) {
        throw new Error('useLanguage must be used within a LanguageProvider');
    }
    return ctx;
};
