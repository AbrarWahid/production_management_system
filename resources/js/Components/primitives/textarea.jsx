import * as React from "react"

import { cn } from "@/lib/utils"
import { fieldControlClasses } from "@/components/primitives/input"

const Textarea = React.forwardRef(({
  className,
  ...props
}, ref) => {
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      className={cn(fieldControlClasses, "flex field-sizing-content min-h-20 px-3 py-2", className)}
      {...props} />
  );
})
Textarea.displayName = "Textarea"

export { Textarea }
