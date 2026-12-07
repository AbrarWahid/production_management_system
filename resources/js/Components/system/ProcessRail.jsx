import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Ordered steps with the current position highlighted.
 * steps: [{ key, label, owner? }], current: key of the active step (steps before it are done).
 */
export default function ProcessRail({ steps, current, label = 'Tahapan proses', orientation = 'horizontal', className }) {
    const vertical = orientation === 'vertical';
    const currentIndex = steps.findIndex((step) => step.key === current);

    return (
        <ol aria-label={label} className={cn('grid gap-2', !vertical && 'sm:grid-flow-col sm:auto-cols-fr', className)}>
            {steps.map((step, index) => {
                const state = index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'upcoming';
                return (
                    <li
                        key={step.key}
                        aria-current={state === 'current' ? 'step' : undefined}
                        className={cn('relative flex items-center gap-3', !vertical && 'sm:flex-col sm:items-start sm:gap-2')}
                    >
                        <div className={cn('flex items-center gap-2', !vertical && 'sm:w-full')}>
                            <span
                                className={cn(
                                    'inline-flex size-7 shrink-0 items-center justify-center rounded-full border text-caption numeric font-medium transition-ui',
                                    state === 'done' && 'border-signal bg-signal text-signal-foreground',
                                    state === 'current' && 'border-signal bg-signal-tint text-signal-hover ring-3 ring-signal/20',
                                    state === 'upcoming' && 'border-line-strong bg-surface text-ink-muted'
                                )}
                            >
                                {state === 'done' ? <Check aria-hidden="true" className="size-3.5" /> : String(index + 1).padStart(2, '0')}
                            </span>
                            <span aria-hidden="true" className={cn('hidden h-px flex-1', !vertical && 'sm:block', index < currentIndex ? 'bg-signal' : 'bg-line', index === steps.length - 1 && 'invisible')} />
                        </div>
                        <div className="min-w-0">
                            <p className={cn('text-body-sm font-medium', state === 'upcoming' ? 'text-ink-muted' : 'text-ink')}>
                                {step.label}
                                <span className="sr-only">{state === 'done' ? ' (selesai)' : state === 'current' ? ' (tahap saat ini)' : ''}</span>
                            </p>
                            {step.owner && <p className="text-caption text-ink-muted">{step.owner}</p>}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
