import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import svgr from 'vite-plugin-svgr';

export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/css/app.css', 'resources/js/app.tsx'],
            refresh: true,
        }),
        react(),
        tailwindcss(),
        svgr({
            svgrOptions: {
                icon: true,
                exportType: 'named',
                namedExport: 'ReactComponent',
            },
        }),
    ],
    resolve: {
        alias: {
            '@': '/resources/js',
        },
    },
    build: {
        target: 'es2020',
        cssCodeSplit: true,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules')) {
                        if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
                            return 'vendor-react';
                        }
                        if (id.includes('@inertiajs') || id.includes('/axios/')) {
                            return 'vendor-inertia';
                        }
                        return 'vendor-misc';
                    }
                },
            },
        },
    },
});
