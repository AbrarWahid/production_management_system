import { Link, router } from '@inertiajs/react';
import { Menu } from '@base-ui/react/menu';
import { ChevronDown, ChevronRight, Eye, LogOut, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isMonitorRole, roleLabel } from '@/lib/navigation';

export const logout = () => router.post(route('logout'));

export function Brand({ className }) {
    return (
        <Link href="/" className={cn('inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-sm outline-none focus-visible:focus-ring', className)}>
            <img src="/images/logo-polman-teks.webp" alt="Polman" className="h-6 w-auto object-contain" />
            <img src="/images/logo-blu-speed.png" alt="BLU Speed" className="h-7 w-auto object-contain" />
            <span className="sr-only">Produksi Polman — ke beranda</span>
        </Link>
    );
}

export function MonitorChip({ className }) {
    return (
        <span
            className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-status-warning-line bg-status-warning-bg px-2 py-1 text-caption font-medium text-status-warning-fg', className)}
            title="Akses baca saja — aksi dibatasi untuk Staff"
        >
            <Eye aria-hidden="true" className="size-3.5" />
            Mode Pantau
            <span className="sr-only">: akses baca saja, aksi dibatasi untuk Staff</span>
        </span>
    );
}

export function Avatar({ name, className }) {
    return (
        <span aria-hidden="true" className={cn('inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-signal-tint text-body-sm font-medium text-signal-hover', className)}>
            {(name || '?').charAt(0).toUpperCase()}
        </span>
    );
}

/** Vertical navigation list used by the staff sidebar and every mobile drawer. */
export function NavList({ items, activeKey, onNavigate, className }) {
    return (
        <ul className={cn('space-y-1', className)}>
            {items.map(({ key, label, route: name, icon: Icon }) => {
                const active = key === activeKey;
                return (
                    <li key={key}>
                        <Link
                            href={route(name)}
                            aria-current={active ? 'page' : undefined}
                            onClick={onNavigate}
                            className={cn(
                                'relative flex min-h-11 items-center gap-3 rounded-md px-3 text-body-sm transition-ui outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                                'before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-full before:bg-signal before:transition-transform before:duration-(--duration-base) before:ease-precise',
                                active
                                    ? 'bg-signal-tint font-medium text-signal-hover before:scale-y-100'
                                    : 'text-ink-secondary before:scale-y-0 hover:bg-surface-sunken hover:text-ink'
                            )}
                        >
                            {Icon && <Icon aria-hidden="true" className={cn('size-[18px] shrink-0', active ? 'text-signal' : 'text-ink-muted')} />}
                            <span className="min-w-0 truncate">{label}</span>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

export function Breadcrumb({ crumbs, className }) {
    return (
        <nav aria-label="Breadcrumb" className={cn('min-w-0', className)}>
            <ol className="flex min-w-0 items-center gap-1.5 text-body-sm">
                {crumbs.map((crumb, index) => {
                    const last = index === crumbs.length - 1;
                    return (
                        <li key={crumb.label} className="flex min-w-0 items-center gap-1.5">
                            {index > 0 && <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-ink-subtle" />}
                            {last ? (
                                <span aria-current="page" className="truncate font-medium text-ink">{crumb.label}</span>
                            ) : (
                                <Link href={route(crumb.route)} className="truncate rounded-sm text-ink-muted transition-ui outline-none hover:text-ink focus-visible:focus-ring">
                                    {crumb.label}
                                </Link>
                            )}
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}

const menuItemClass = 'flex min-h-10 w-full cursor-default items-center gap-2.5 rounded-sm px-2.5 text-body-sm text-ink-secondary outline-none select-none data-[highlighted]:bg-surface-sunken data-[highlighted]:text-ink';

/** Account dropdown (profile + logout). Keyboard support comes from base-ui Menu. */
export function UserMenu({ user, compact = false, className }) {
    return (
        <Menu.Root>
            <Menu.Trigger
                className={cn(
                    'inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface py-1 pr-2 pl-1 text-body-sm font-medium text-ink transition-ui outline-none hover:border-line-strong focus-visible:ring-3 focus-visible:ring-ring/40 data-[popup-open]:border-line-strong',
                    compact && 'pr-1',
                    className
                )}
            >
                <Avatar name={user.name} />
                {compact ? (
                    <span className="sr-only">Buka menu akun {user.name}</span>
                ) : (
                    <>
                        <span className="max-w-[10rem] truncate">{user.name.split(' ')[0]}</span>
                        <span className="sr-only">, buka menu akun</span>
                        <ChevronDown aria-hidden="true" className="size-4 text-ink-muted" />
                    </>
                )}
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Positioner sideOffset={8} align="end" className="z-50 outline-none">
                    <Menu.Popup className="w-64 origin-(--transform-origin) rounded-lg border border-line bg-surface p-1.5 shadow-overlay outline-none transition-[opacity,scale] duration-(--duration-fast) ease-precise data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
                        <div className="border-b border-line px-2.5 pt-1.5 pb-2.5">
                            <p className="truncate text-body-sm font-medium text-ink">{user.name}</p>
                            <p className="truncate text-caption text-ink-muted">{user.email}</p>
                            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-caption text-ink-secondary">
                                {roleLabel(user.role)}
                                {isMonitorRole(user.role) && <MonitorChip />}
                            </p>
                        </div>
                        <div className="pt-1.5">
                            <Menu.LinkItem render={<Link href={route('profile.edit')} />} className={menuItemClass}>
                                <Settings aria-hidden="true" className="size-4 text-ink-muted" /> Profil
                            </Menu.LinkItem>
                            <Menu.Item onClick={logout} className={cn(menuItemClass, 'data-[highlighted]:bg-status-danger-bg data-[highlighted]:text-status-danger-fg')}>
                                <LogOut aria-hidden="true" className="size-4" /> Keluar
                            </Menu.Item>
                        </div>
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    );
}
