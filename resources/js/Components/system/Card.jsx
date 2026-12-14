import { cn } from '@/lib/utils';

/**
 * PMS Card: a white, hairline-bordered surface for one coherent block of a page.
 * <Card><Card.Header><Card.Title/><Card.Description/></Card.Header><Card.Body/></Card>
 */
export default function Card({ className, ...props }) {
    return <div className={cn('rounded-xl border border-line bg-card text-card-foreground shadow-raised', className)} {...props} />;
}

Card.Header = function CardHeader({ className, ...props }) {
    return <div className={cn('flex flex-col space-y-1.5 p-6', className)} {...props} />;
};

Card.Title = function CardTitle({ className, ...props }) {
    return <h3 className={cn('text-2xl leading-none font-semibold tracking-tight text-ink', className)} {...props} />;
};

Card.Description = function CardDescription({ className, ...props }) {
    return <p className={cn('text-sm text-muted-foreground', className)} {...props} />;
};

Card.Body = function CardBody({ className, ...props }) {
    return <div className={cn('p-6 pt-0', className)} {...props} />;
};
