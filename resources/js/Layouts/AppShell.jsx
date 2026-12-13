import { Link, usePage } from '@inertiajs/react';
import { motion } from 'framer-motion';
import { LogOut, Plus, Settings } from 'lucide-react';
import { useRef } from 'react';
import { buttonVariants } from '@/components/primitives/button';
import MobileMenu from '@/components/shell/MobileMenu';
import { Avatar, Brand, Breadcrumb, MonitorChip, NavList, UserMenu, logout } from '@/components/shell/ShellParts';
import { useFlashToasts } from '@/hooks/useFlashToasts';
import { transition } from '@/lib/motion';
import { isMonitorRole, navigationFor, resolveLocation, roleLabel } from '@/lib/navigation';
import { cn } from '@/lib/utils';

const SEEN_KEY = 'pms-shell-entered';

/** Sidebar entrance plays once per browser session, not on every Inertia visit. */
function useFirstEntrance() {
    const first = useRef(null);
    if (first.current === null) {
        try {
            first.current = !window.sessionStorage.getItem(SEEN_KEY);
            window.sessionStorage.setItem(SEEN_KEY, '1');
        } catch {
            first.current = false;
        }
    }
    return first.current;
}

function SkipLink() {
    return (
        <a href="#main-content" className="sr-only z-[60] rounded-md bg-surface px-4 py-2 text-body-sm font-medium text-ink shadow-overlay focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus-visible:focus-ring">
            Lewati ke konten utama
        </a>
    );
}

function DrawerAccount({ user, close }) {
    return (
        <div className="mt-auto space-y-1 border-t border-line pt-3">
            <div className="flex items-center gap-3 px-2 pb-2">
                <Avatar name={user.name} />
                <div className="min-w-0">
                    <p className="truncate text-body-sm font-medium text-ink">{user.name}</p>
                    <p className="truncate text-caption text-ink-muted">{roleLabel(user.role)}</p>
                </div>
            </div>
            {isMonitorRole(user.role) && <MonitorChip className="mx-2 mb-1" />}
            <Link href={route('profile.edit')} onClick={close} className="flex min-h-11 items-center gap-3 rounded-md px-3 text-body-sm text-ink-secondary transition-ui outline-none hover:bg-surface-sunken hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/40">
                <Settings aria-hidden="true" className="size-[18px] text-ink-muted" /> Profil
            </Link>
            <button type="button" onClick={logout} className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-body-sm text-status-danger-fg transition-ui outline-none hover:bg-status-danger-bg focus-visible:ring-3 focus-visible:ring-ring/40">
                <LogOut aria-hidden="true" className="size-[18px]" /> Keluar
            </button>
        </div>
    );
}

function StaffShell({ user, nav, location, header, actions, children }) {
    const animate = useFirstEntrance();
    const monitor = isMonitorRole(user.role);

    return (
        <div className="relative min-h-screen bg-canvas">
            <SkipLink />

            <motion.aside
                aria-label="Navigasi utama"
                initial={animate ? { opacity: 0, x: -12 } : false}
                animate={{ opacity: 1, x: 0 }}
                transition={transition.slow}
                className="fixed inset-y-3 left-3 z-30 hidden w-64 flex-col rounded-xl border border-line bg-surface lg:flex"
            >
                <div className="flex h-16 shrink-0 items-center px-5"><Brand /></div>
                <div className="flex-1 overflow-y-auto px-3 pb-4">
                    <p className="eyebrow px-3 pt-2 pb-2 text-ink-muted">{nav.area}</p>
                    <NavList items={nav.items} activeKey={location.active?.key} />
                </div>
                <div className="shrink-0 border-t border-line p-3">
                    <div className="flex items-center gap-3 rounded-lg p-2">
                        <Avatar name={user.name} />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-body-sm font-medium text-ink">{user.name}</p>
                            <p className="truncate text-caption text-ink-muted">{roleLabel(user.role)}</p>
                        </div>
                        <Link href={route('profile.edit')} aria-label="Profil" className="inline-flex size-9 items-center justify-center rounded-md text-ink-muted transition-ui outline-none hover:bg-surface-sunken hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/40">
                            <Settings aria-hidden="true" className="size-4" />
                        </Link>
                        <button type="button" onClick={logout} aria-label="Keluar" className="inline-flex size-9 items-center justify-center rounded-md text-ink-muted transition-ui outline-none hover:bg-status-danger-bg hover:text-status-danger-fg focus-visible:ring-3 focus-visible:ring-ring/40">
                            <LogOut aria-hidden="true" className="size-4" />
                        </button>
                    </div>
                </div>
            </motion.aside>

            <div className="lg:pl-[calc(16rem+1.5rem)]">
                <header className="sticky top-0 z-20 px-2 pt-2 sm:px-3 sm:pt-3">
                    <div className="flex h-14 items-center gap-2 rounded-xl border border-line bg-surface/90 pr-2 pl-1 backdrop-blur-md sm:gap-3 sm:pl-2 lg:h-16 lg:pl-5">
                        <MobileMenu className="lg:hidden" title={nav.area}>
                            {(close) => (
                                <>
                                    <Brand className="mb-4 px-2" />
                                    <nav aria-label="Navigasi utama (mobile)">
                                        <NavList items={nav.items} activeKey={location.active?.key} onNavigate={close} />
                                    </nav>
                                    <DrawerAccount user={user} close={close} />
                                </>
                            )}
                        </MobileMenu>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-body-sm font-medium text-ink lg:hidden">{location.title}</p>
                            <Breadcrumb crumbs={location.crumbs} className="hidden lg:block" />
                        </div>
                        {monitor && <MonitorChip className="hidden sm:inline-flex" />}
                        {actions && <div className="flex items-center gap-2">{actions}</div>}
                        <UserMenu user={user} compact className="lg:hidden" />
                    </div>
                </header>

                {header && (
                    <div className="hidden pt-6 pb-2 lg:block">
                        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">{header}</div>
                    </div>
                )}

                <main id="main-content" tabIndex={-1} className="outline-none">{children}</main>
            </div>
        </div>
    );
}

function CustomerShell({ user, nav, location, children }) {
    return (
        <div className="relative min-h-screen bg-canvas">
            <SkipLink />

            <header className="sticky top-0 z-30 px-2 pt-2 sm:px-4 sm:pt-3">
                <nav aria-label="Navigasi utama" className="mx-auto flex h-16 max-w-7xl items-center gap-3 rounded-xl border border-line bg-surface/90 pr-2 pl-4 backdrop-blur-md sm:pl-5">
                    <Brand />
                    <ul className="mx-auto hidden items-center gap-1 lg:flex">
                        {nav.items.map((item) => {
                            const active = item.key === location.active?.key;
                            return (
                                <li key={item.key}>
                                    <Link
                                        href={route(item.route)}
                                        aria-current={active ? 'page' : undefined}
                                        className={cn(
                                            'relative inline-flex min-h-11 items-center px-3 text-body-sm transition-ui outline-none focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/40',
                                            'after:absolute after:inset-x-3 after:bottom-2 after:h-0.5 after:rounded-full after:transition-transform after:duration-(--duration-base) after:ease-precise',
                                            active
                                                ? 'font-medium text-ink after:scale-x-100 after:bg-signal'
                                                : 'text-ink-secondary after:origin-right after:scale-x-0 after:bg-ink hover:text-ink hover:after:origin-left hover:after:scale-x-100'
                                        )}
                                    >
                                        {item.label}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                    <div className="ml-auto flex items-center gap-2 lg:ml-0">
                        <Link href={route(nav.cta.route)} className={cn(buttonVariants({ size: 'lg' }), 'hidden h-11 sm:inline-flex')}>
                            {nav.cta.label} <Plus aria-hidden="true" data-icon="inline-end" />
                        </Link>
                        <UserMenu user={user} className="hidden lg:inline-flex" />
                        <MobileMenu className="lg:hidden" side="top" title="Menu customer">
                            {(close) => (
                                <>
                                    <ul className="space-y-1">
                                        {nav.items.map((item) => {
                                            const active = item.key === location.active?.key;
                                            const Icon = item.icon;
                                            return (
                                                <li key={item.key}>
                                                    <Link
                                                        href={route(item.route)}
                                                        onClick={close}
                                                        aria-current={active ? 'page' : undefined}
                                                        className={cn(
                                                            'flex min-h-12 items-center gap-3 rounded-md px-3 text-body transition-ui outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                                                            active ? 'bg-signal-tint font-medium text-signal-hover' : 'text-ink-secondary hover:bg-surface-sunken hover:text-ink'
                                                        )}
                                                    >
                                                        <Icon aria-hidden="true" className={cn('size-5', active ? 'text-signal' : 'text-ink-muted')} />
                                                        {item.label}
                                                    </Link>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                    <Link href={route(nav.cta.route)} onClick={close} className={cn(buttonVariants({ size: 'lg' }), 'mt-3 h-12 w-full sm:hidden')}>
                                        {nav.cta.label} <Plus aria-hidden="true" data-icon="inline-end" />
                                    </Link>
                                    <DrawerAccount user={user} close={close} />
                                </>
                            )}
                        </MobileMenu>
                    </div>
                </nav>
            </header>

            <main id="main-content" tabIndex={-1} className="outline-none">
                <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</div>
            </main>
        </div>
    );
}

/**
 * Unified application shell. `frame` comes from the legacy layout wrappers so
 * page markup keeps its existing container assumptions.
 */
export default function AppShell({ frame = 'staff', header, actions, children }) {
    const { auth, flash } = usePage().props;
    useFlashToasts(flash);

    const user = auth.user;
    const nav = navigationFor(user.role);
    const location = resolveLocation(nav, (pattern) => route().current(pattern));
    const Shell = frame === 'customer' ? CustomerShell : StaffShell;

    return <Shell user={user} nav={nav} location={location} header={header} actions={actions}>{children}</Shell>;
}
