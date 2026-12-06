import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
      tone: {
        neutral: "border-status-neutral-line bg-status-neutral-bg text-status-neutral-fg",
        info: "border-status-info-line bg-status-info-bg text-status-info-fg",
        warning: "border-status-warning-line bg-status-warning-bg text-status-warning-fg",
        success: "border-status-success-line bg-status-success-bg text-status-success-fg",
        danger: "border-status-danger-line bg-status-danger-bg text-status-danger-fg",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const DOT_CLASSES = {
  neutral: "bg-status-neutral-dot",
  info: "bg-status-info-dot",
  warning: "bg-status-warning-dot",
  success: "bg-status-success-dot",
  danger: "bg-status-danger-dot",
}

function Badge({
  className,
  variant = "default",
  tone,
  dot = false,
  render,
  children,
  ...props
}) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps({
      className: cn(badgeVariants(tone ? { variant: null, tone } : { variant }), tone && "h-6 px-2.5", className),
      children: (
        <>
          {tone && dot && <span aria-hidden="true" className={cn("size-1.5 rounded-full", DOT_CLASSES[tone])} />}
          {children}
        </>
      ),
    }, props),
    render,
    state: {
      slot: "badge",
      variant,
    },
  });
}

export { Badge, badgeVariants }
