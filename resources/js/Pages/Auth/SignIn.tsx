import React, { useState } from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../../components/common/LanguageSwitcher';
import { SharedPageProps } from '../../types';

export default function SignIn() {
    const { t } = useLanguage();
    const { branding } = usePage<SharedPageProps>().props;
    const brandName = branding?.brand_name || 'ARIES Command';
    const primaryColor = branding?.primary_color || '#435ebe';
    const [showPassword, setShowPassword] = useState(false);
    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: true,
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post('/signin');
    };

    const fillDefault = () => {
        setData({
            email: 'admin@aries.com',
            password: 'admin123',
            remember: true,
        });
    };

    return (
        <div className="min-h-screen flex bg-white dark:bg-gray-950">
            <Head title={t('auth.signIn')} />

            {/* Left: SpotV3 Brand Info Panel */}
            <div
                className="hidden lg:flex lg:w-1/2 text-white p-12 flex-col justify-between relative overflow-hidden"
                style={{ backgroundColor: primaryColor }}
            >
                <div className="relative z-10">
                    <div className="flex items-center gap-3 mb-16">
                        {branding?.logo_url ? (
                            <img
                                src={branding.logo_url}
                                alt={brandName}
                                className="w-10 h-10 rounded-lg object-cover bg-white/15 ring-1 ring-white/25"
                            />
                        ) : (
                            <div className="w-10 h-10 rounded-lg bg-white/15 backdrop-blur-xs flex items-center justify-center">
                                <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                                </svg>
                            </div>
                        )}
                        <span className="text-xl font-bold tracking-tight">{brandName}</span>
                    </div>

                    <div className="mb-8 max-w-md">
                        <h2 className="text-3xl font-bold mb-3 leading-tight">{t('auth.heroTitle')}</h2>
                        <p className="text-blue-100 leading-relaxed text-sm">{t('auth.heroDesc')}</p>
                    </div>
                </div>

                <p className="text-blue-200 text-xs relative z-10">
                    {branding?.footer_text || `© ${new Date().getFullYear()} ${brandName}`}
                </p>

                {/* SpotV3 Signature Cyan Decorative Circles */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-[#41bbdd] rounded-full opacity-20 -mr-32 -mt-32" />
                <div className="absolute bottom-0 left-0 w-48 h-48 bg-[#41bbdd] rounded-full opacity-10 -ml-24 -mb-24" />
            </div>

            {/* Right: SpotV3 Clean Login Form */}
            <div className="w-full lg:w-1/2 flex items-center justify-center p-8 bg-white dark:bg-gray-950 relative">
                {/* Language Switcher Top-Right */}
                <div className="absolute top-6 right-6">
                    <LanguageSwitcher />
                </div>

                <div className="w-full max-w-sm">
                    {/* Mobile Brand Header */}
                    <div className="flex items-center justify-center gap-2.5 mb-8 lg:hidden">
                        <div className="w-9 h-9 rounded-lg bg-[#435ebe] text-white flex items-center justify-center">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                            </svg>
                        </div>
                        <span className="text-lg font-bold text-gray-900 dark:text-white">ARIES Command</span>
                    </div>

                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-1">{t('auth.signIn')}</h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">{t('auth.signInDesc')}</p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        {errors.email && (
                            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded text-sm text-red-700 dark:text-red-400">
                                {errors.email}
                            </div>
                        )}

                        <div>
                            <label htmlFor="email" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                {t('auth.email')}
                            </label>
                            <input
                                id="email"
                                type="email"
                                value={data.email}
                                onChange={(e) => setData('email', e.target.value)}
                                required
                                autoComplete="email"
                                placeholder={t('auth.emailPlaceholder')}
                                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-md text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-[#435ebe] focus:border-[#435ebe]"
                            />
                        </div>

                        <div>
                            <label htmlFor="password" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                {t('auth.password')}
                            </label>
                            <div className="relative">
                                <input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    value={data.password}
                                    onChange={(e) => setData('password', e.target.value)}
                                    required
                                    autoComplete="current-password"
                                    placeholder={t('auth.passwordPlaceholder')}
                                    className="w-full px-3 py-2 pr-10 border border-gray-300 dark:border-gray-700 rounded-md text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-[#435ebe] focus:border-[#435ebe]"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                                >
                                    {!showPassword ? (
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                        </svg>
                                    ) : (
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                                        </svg>
                                    )}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between text-xs pt-0.5">
                            <label className="flex items-center gap-2 text-gray-600 dark:text-gray-400 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={data.remember}
                                    onChange={(e) => setData('remember', e.target.checked)}
                                    className="rounded border-gray-300 text-[#435ebe] focus:ring-[#435ebe]"
                                />
                                {t('auth.rememberMe')}
                            </label>
                            <button
                                type="button"
                                onClick={fillDefault}
                                className="text-[#435ebe] hover:underline font-medium"
                            >
                                {t('auth.autoFill')}
                            </button>
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full py-2.5 px-4 bg-[#435ebe] hover:bg-[#3a51a8] text-white text-sm font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#435ebe] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            {processing ? t('auth.signingIn') : t('auth.signIn')}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
