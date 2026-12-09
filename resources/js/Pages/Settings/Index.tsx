import React, { useState } from 'react';
import { usePage } from '@inertiajs/react';
import AppLayout from '../../layout/AppLayout';
import { SharedPageProps } from '../../types';

interface Props {
    botConfig: {
        appUrl: string;
        laravelVersion: string;
        phpVersion: string;
        dbConnection: string;
        dbDatabase: string;
        guildId: string;
        welcomeChannelId: string;
        ticketCategoryId: string;
        closedCategoryId: string;
        verifiedRoleId: string;
        discordConfigured: boolean;
        ocrEngine: string;
    };
}

export default function SettingsIndex({ botConfig }: Props) {
    const { auth } = usePage<SharedPageProps>().props;
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    const copyValue = (key: string, val: string) => {
        navigator.clipboard.writeText(val);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 1800);
    };

    const items = [
        { label: 'Application URL', value: botConfig.appUrl },
        { label: 'Laravel Version', value: `Laravel ${botConfig.laravelVersion} (PHP ${botConfig.phpVersion})` },
        { label: 'Database Driver', value: `${botConfig.dbConnection} (${botConfig.dbDatabase})` },
        { label: 'Discord Guild ID', value: botConfig.guildId },
        { label: 'Welcome Channel ID', value: botConfig.welcomeChannelId },
        { label: 'Ticket Category ID', value: botConfig.ticketCategoryId },
        { label: 'Closed Category ID', value: botConfig.closedCategoryId },
        { label: 'Verified Role ID', value: botConfig.verifiedRoleId },
        { label: 'OCR Engine', value: botConfig.ocrEngine },
    ];

    return (
        <AppLayout title="Settings">
            <div className="space-y-6 max-w-4xl">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">System Settings</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Active Full Laravel 13 + Inertia React Monolith configuration
                    </p>
                </div>

                <div className="p-6 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                    <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">Authenticated Admin</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                        <div>
                            <p className="text-xs text-gray-500">Name</p>
                            <p className="font-semibold text-gray-900 dark:text-white">{auth.user?.name}</p>
                        </div>
                        <div>
                            <p className="text-xs text-gray-500">Email</p>
                            <p className="font-semibold text-gray-900 dark:text-white">{auth.user?.email}</p>
                        </div>
                        <div>
                            <p className="text-xs text-gray-500">Session Security</p>
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400">
                                Laravel Session + CSRF
                            </span>
                        </div>
                    </div>
                </div>

                <div className="p-6 rounded-2xl bg-white dark:bg-white/[0.03] border border-gray-200 dark:border-gray-800">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-white">Environment & Bot Configuration</h3>
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${botConfig.discordConfigured ? 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400' : 'bg-error-50 text-error-700'}`}>
                            {botConfig.discordConfigured ? 'Discord Token Configured' : 'Discord Token Missing'}
                        </span>
                    </div>

                    <div className="divide-y divide-gray-100 dark:divide-gray-800">
                        {items.map((item) => (
                            <div key={item.label} className="py-3 flex items-center justify-between gap-4">
                                <div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">{item.label}</p>
                                    <p className="font-mono text-sm text-gray-900 dark:text-white mt-0.5">{item.value}</p>
                                </div>
                                <button
                                    onClick={() => copyValue(item.label, item.value)}
                                    className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                                >
                                    {copiedKey === item.label ? 'Copied âœ“' : 'Copy'}
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
