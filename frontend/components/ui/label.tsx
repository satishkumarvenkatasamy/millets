"use client";

import * as React from "react";
import clsx from "clsx";

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {}

export const Label = React.forwardRef<HTMLLabelElement, LabelProps>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={clsx("text-sm font-medium leading-none text-emerald-900 dark:text-emerald-100", className)}
    {...props}
  />
));
Label.displayName = "Label";
