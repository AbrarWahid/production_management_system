import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge"

/** Design-system type scale (resources/css/design-system/theme.css) is a font-size group, not a text colour. */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["display-2xl", "display-xl", "display-lg", "heading-1", "heading-2", "heading-3", "body-lg", "body", "body-sm", "caption", "eyebrow", "data"] }],
    },
  },
})

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
