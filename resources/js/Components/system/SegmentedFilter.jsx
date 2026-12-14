import { motion } from 'framer-motion';
import { useId, useRef } from 'react';
import { transition } from '@/lib/motion';
import { cn } from '@/lib/utils';

/**
 * Single-choice filter rendered as a radio group (arrow keys move the selection).
 * options: [{ value, label, count? }]
 */
export default function SegmentedFilter({ options, value, onChange, label, className }) {
    const indicatorId = useId();
    const refs = useRef([]);
    const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));

    const select = (index) => {
        const next = (index + options.length) % options.length;
        onChange(options[next].value);
        refs.current[next]?.focus();
    };

    const onKeyDown = (event) => {
        const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        if (keys[event.key]) {
            event.preventDefault();
            select(selectedIndex + keys[event.key]);
        } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            select(event.key === 'Home' ? 0 : options.length - 1);
        }
    };

    return (
        <div
            role="radiogroup"
            aria-label={label}
            onKeyDown={onKeyDown}
            className={cn('inline-flex max-w-full gap-1 overflow-x-auto rounded-md bg-surface-sunken p-1 no-scrollbar', className)}
        >
            {options.map((option, index) => {
                const checked = index === selectedIndex;
                return (
                    <button
                        key={option.value}
                        ref={(el) => (refs.current[index] = el)}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        tabIndex={checked ? 0 : -1}
                        onClick={() => onChange(option.value)}
                        className={cn(
                            'relative inline-flex h-8 shrink-0 items-center gap-2 rounded-sm px-3 text-sm font-medium pointer-coarse:h-11 transition-ui outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
                            checked ? 'text-ink' : 'text-ink-muted hover:text-ink'
                        )}
                    >
                        {checked && (
                            <motion.span
                                layoutId={indicatorId}
                                transition={transition.base}
                                className="absolute inset-0 rounded-sm bg-surface shadow-raised"
                                aria-hidden="true"
                            />
                        )}
                        <span className="relative">{option.label}</span>
                        {option.count !== undefined && (
                            <span className={cn('relative numeric rounded-sm px-1.5 text-xs', checked ? 'bg-signal-tint text-signal-hover' : 'bg-line text-ink-secondary')}>
                                {option.count}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
