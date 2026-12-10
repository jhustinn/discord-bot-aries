import React from 'react';
import { Link, usePage } from '@inertiajs/react';
import { NAV_ITEMS } from './navConfig';

interface BreadcrumbProps {
    pageTitle?: string;
}

const Breadcrumb: React.FC<BreadcrumbProps> = ({ pageTitle }) => {
    const { url } = usePage();
    const currentPath = url.split('?')[0];

    const crumbs: { name: string; url: string | null }[] = [{ name: 'Home', url: '/' }];

    if (currentPath === '/') {
        crumbs.push({ name: 'Dashboard', url: null });
    } else {
        let matched = false;
        for (const item of NAV_ITEMS) {
            if (item.path === currentPath) {
                crumbs.push({ name: item.name, url: null });
                matched = true;
                break;
            }
            if (item.subItems) {
                const sub = item.subItems.find(
                    (c) => c.path === currentPath || currentPath.startsWith(c.path + '/')
                );
                if (sub) {
                    crumbs.push({ name: item.name, url: null });
                    crumbs.push({ name: sub.name, url: null });
                    matched = true;
                    break;
                }
            }
        }
        if (!matched) {
            const fallback =
                pageTitle ||
                currentPath
                    .split('/')
                    .filter(Boolean)
                    .pop()
                    ?.replace(/-/g, ' ') ||
                'Page';
            crumbs.push({
                name: fallback.charAt(0).toUpperCase() + fallback.slice(1),
                url: null,
            });
        }
    }

    if (crumbs.length <= 1) return null;

    return (
        <nav className="hidden md:flex items-center text-sm text-gray-500 dark:text-gray-400 mb-4">
            {crumbs.map((crumb, index) => (
                <React.Fragment key={`${crumb.name}-${index}`}>
                    {index > 0 && <span className="mx-2 text-gray-300 dark:text-gray-600">/</span>}
                    {crumb.url && index < crumbs.length - 1 ? (
                        <Link
                            href={crumb.url}
                            className="hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
                        >
                            {crumb.name}
                        </Link>
                    ) : (
                        <span
                            className={
                                index === crumbs.length - 1
                                    ? 'text-gray-900 dark:text-white font-medium'
                                    : 'text-gray-500 dark:text-gray-400'
                            }
                        >
                            {crumb.name}
                        </span>
                    )}
                </React.Fragment>
            ))}
        </nav>
    );
};

export default Breadcrumb;
