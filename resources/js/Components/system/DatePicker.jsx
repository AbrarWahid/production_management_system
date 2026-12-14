import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { DayPicker } from 'react-day-picker';
import { toDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import Button, { buttonClasses } from './Button';
import { PopoverPopup, PopoverPrimitive } from './Popover';

/**
 * PMS date field: an outline trigger showing the chosen date (or the placeholder) that opens a month calendar in a
 * popover. Value in and out is 'yyyy-MM-dd' ('' when empty), the format the backend validates. Display and calendar
 * are always Indonesian ("14 Desember 2026", Senin–Minggu) so every form reads the same (CP13B.2). The calendar
 * opens on the selected date's month, and date-only values are parsed as local calendar days (Phase 11).
 *
 * The trigger is labelled by the caller's visible label (`labelledBy`, which should include `valueId`) and carries
 * aria-invalid / aria-describedby for errors. Keyboard: Enter/Space opens, arrow keys move by day, Enter picks,
 * Escape closes and returns focus to the trigger (react-day-picker + @base-ui/react popover).
 *
 * appearance: "field" (operational forms) | "soft" (customer/RFQ forms on the canvas tone)
 */
const APPEARANCE = {
    field: { trigger: 'h-11 w-full justify-start text-left font-normal', icon: null, popup: 'w-auto p-0' },
    soft: {
        trigger: 'w-full h-11 rounded-xl bg-canvas border-line justify-start text-left font-normal hover:bg-surface-sunken',
        icon: 'mr-2 h-4 w-4',
        popup: 'w-auto p-0 rounded-xl',
    },
};

function DayButton({ day, modifiers, className, ...props }) {
    const ref = useRef(null);
    useEffect(() => {
        if (modifiers.focused) ref.current?.focus();
    }, [modifiers.focused]);

    return (
        <Button
            ref={ref}
            variant="ghost"
            size="icon"
            data-selected-single={modifiers.selected || undefined}
            className={cn(
                'relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 border-0 leading-none font-normal',
                'group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10 group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-[3px] group-data-[focused=true]/day:ring-ring/50',
                'data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground',
                className,
            )}
            {...props}
        />
    );
}

function Chevron({ className, orientation, ...props }) {
    const Icon = orientation === 'left' ? ChevronLeft : orientation === 'right' ? ChevronRight : ChevronDown;
    return <Icon className={cn('size-4', className)} {...props} />;
}

const NAV_BUTTON = cn(buttonClasses({ variant: 'ghost' }), 'size-(--cell-size) p-0 select-none aria-disabled:opacity-50');

function MonthCalendar({ selected, onSelect }) {
    return (
        <DayPicker
            mode="single"
            showOutsideDays
            locale={idLocale}
            selected={selected}
            defaultMonth={selected}
            onSelect={onSelect}
            className="bg-transparent p-3 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(8)]"
            classNames={{
                root: 'w-fit',
                months: 'relative flex flex-col gap-4 md:flex-row',
                month: 'flex w-full flex-col gap-4',
                nav: 'absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1',
                button_previous: NAV_BUTTON,
                button_next: NAV_BUTTON,
                month_caption: 'flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)',
                caption_label: 'font-medium select-none text-sm',
                month_grid: 'w-full border-collapse',
                weekdays: 'flex',
                weekday: 'flex-1 rounded-(--cell-radius) text-[0.8rem] font-normal text-muted-foreground select-none',
                week: 'mt-2 flex w-full',
                day: 'group/day relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center select-none [&:first-child[data-selected=true]_button]:rounded-l-(--cell-radius) [&:last-child[data-selected=true]_button]:rounded-r-(--cell-radius)',
                today: 'rounded-(--cell-radius) bg-muted text-foreground data-[selected=true]:rounded-none',
                outside: 'text-muted-foreground aria-selected:text-muted-foreground',
                disabled: 'text-muted-foreground opacity-50',
                hidden: 'invisible',
            }}
            components={{ Chevron, DayButton }}
        />
    );
}

export default function DatePicker({
    value,
    onChange,
    placeholder = 'Pilih Tanggal',
    valueId,
    labelledBy,
    describedBy,
    invalid = false,
    icon: Icon = CalendarIcon,
    appearance = 'field',
    triggerClassName,
}) {
    const look = APPEARANCE[appearance] ?? APPEARANCE.field;
    const date = toDate(value) ?? undefined;

    return (
        <PopoverPrimitive.Root>
            <PopoverPrimitive.Trigger
                render={
                    <Button
                        variant="outline"
                        aria-labelledby={labelledBy}
                        aria-describedby={describedBy || undefined}
                        aria-invalid={invalid ? true : undefined}
                        className={cn(look.trigger, !value && 'text-muted-foreground', triggerClassName)}
                    />
                }
            >
                <Icon aria-hidden="true" className={look.icon ?? undefined} />
                <span id={valueId}>{date ? format(date, 'PPP', { locale: idLocale }) : placeholder}</span>
            </PopoverPrimitive.Trigger>
            <PopoverPopup align="start" className={look.popup}>
                <MonthCalendar selected={date} onSelect={(picked) => onChange(picked ? format(picked, 'yyyy-MM-dd') : '')} />
            </PopoverPopup>
        </PopoverPrimitive.Root>
    );
}
