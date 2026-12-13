import '../css/app.css';
import './bootstrap';

import { createInertiaApp, router } from '@inertiajs/react';
import { MotionConfig } from 'framer-motion';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';
import { Toaster } from '@/components/primitives/sonner';
import { applySurface } from '@/lib/surface';

const appName = import.meta.env.VITE_APP_NAME || 'Produksi Polman';

router.on('navigate', (event) => applySurface(event.detail.page.component));

createInertiaApp({
    title: (title) => `${title} - ${appName}`,
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.jsx`,
            import.meta.glob('./Pages/**/*.jsx'),
        ),
    setup({ el, App, props }) {
        const root = createRoot(el);

        root.render(
            <MotionConfig reducedMotion="user">
                <App {...props} />
                <Toaster />
            </MotionConfig>
        );
    },
    progress: {
        color: '#1F4FCC',
    },
});
