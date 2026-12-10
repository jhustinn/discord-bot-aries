import '../css/app.css';
import { createRoot } from 'react-dom/client';
import { createInertiaApp } from '@inertiajs/react';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';

const appName = 'ARIES Command';

// Lazy route-level code splitting: each page loads only its own tiny chunk
const pages = import.meta.glob('./Pages/**/*.tsx');

createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    resolve: async (name) => {
        const loader = pages[`./Pages/${name}.tsx`];
        if (!loader) {
            throw new Error(`Inertia page not found: ./Pages/${name}.tsx`);
        }
        return (await loader()) as any;
    },
    setup({ el, App, props }) {
        const initialLocale = (props.initialPage?.props as Record<string, unknown>)?.locale as
            | string
            | undefined;

        createRoot(el).render(
            <ThemeProvider>
                <LanguageProvider initialLocale={initialLocale}>
                    <App {...props} />
                </LanguageProvider>
            </ThemeProvider>
        );
    },
    progress: {
        delay: 120,
        color: '#435ebe',
        includeCSS: true,
        showSpinner: false,
    },
});
