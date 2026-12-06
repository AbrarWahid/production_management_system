import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"

const fieldControlClasses =
  "w-full min-w-0 rounded-md border border-input bg-surface text-base text-ink shadow-xs transition-ui outline-none placeholder:text-muted-foreground hover:border-line-strong focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:opacity-60 [&[readonly]]:bg-surface-sunken aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15 md:text-sm"

const Input = React.forwardRef(({
  className,
  type,
  ...props
}, ref) => {
  return (
    <InputPrimitive
      ref={ref}
      type={type}
      data-slot="input"
      className={cn(
        fieldControlClasses,
        "h-10 px-3 py-1 file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        className
      )}
      {...props} />
  );
})
Input.displayName = "Input"

export { Input, fieldControlClasses }
