import { Search, X } from 'lucide-react';
import { useId, useRef } from 'react';
import { Input } from '@/components/primitives/input';
import { cn } from '@/lib/utils';

export default function SearchField({ value, onChange, label = 'Cari', placeholder, className, ...props }) {
    const id = useId();
    const inputRef = useRef(null);

    return (
        <div role="search" className={cn('relative w-full sm:w-72', className)}>
            <label htmlFor={id} className="sr-only">{label}</label>
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
            <Input
                ref={inputRef}
                id={id}
                type="search"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className="pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
                {...props}
            />
            {value && (
                <button
                    type="button"
                    onClick={() => {
                        onChange('');
                        inputRef.current?.focus();
                    }}
                    className="absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-ink-muted transition-ui outline-none hover:bg-surface-sunken hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/40"
                    aria-label="Hapus pencarian"
                >
                    <X aria-hidden="true" className="size-4" />
                </button>
            )}
        </div>
    );
}
