import React, { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Locale } from '../../i18n/translations';

const LANGUAGES: { code: Locale; short: string; label: string; native: string }[] = [
    { code: 'id', short: 'ID', label: 'Indonesia', native: 'Bahasa Indonesia' },
    { code: 'en', short: 'EN', label: 'English', native: 'English (US)' },
];

export const LanguageSwitcher: React.FC = () => {
    const { locale, setLocale, t } = useLanguage();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    const current = LANGUAGES.find((l) => l.code === locale) || LANGUAGES[0];

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg transition-colors"
                title={t('common.language')}
                aria-label={t('common.language')}
            >
                <svg className="w-4 h-4 text-gray-500 dark:text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 013 12c0-1.605.42-3.113 1.157-4.418"
                    />
                </svg>
                <span>{current.short}</span>
                <svg
                    className={`w-3 h-3 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
            </button>

            {open && (
                <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-lg shadow-lg py-1.5 z-50">
                    <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        {t('common.language')}
                    </p>
                    {LANGUAGES.map((lang) => {
                        const active = lang.code === locale;
                        return (
                            <button
                                key={lang.code}
                                type="button"
                                onClick={() => {
                                    setOpen(false);
                                    if (!active) setLocale(lang.code);
                                }}
                                className={`w-full px-3 py-2 text-left flex items-center justify-between text-xs transition-colors ${
                                    active
                                        ? 'bg-[#435ebe]/10 text-[#435ebe] dark:text-blue-300 font-semibold'
                                        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800'
                                }`}
                            >
                                <span className="flex items-center gap-2">
                                    <span className="inline-flex items-center justify-center w-6 h-5 rounded text-[10px] font-bold bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                                        {lang.short}
                                    </span>
                                    <span>{lang.native}</span>
                                </span>
                                {active && (
                                    <svg className="w-4 h-4 text-[#435ebe] dark:text-blue-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                    </svg>
                                )}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default LanguageSwitcher;
