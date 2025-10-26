"use client";

import * as React from "react";
import clsx from "clsx";

type Variant = "default" | "ghost";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", ...props }, ref) => {
    const base = "inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors";
    const palette: Record<Variant, string> = {
      default: "bg-emerald-600 text-white hover:bg-emerald-700",
      ghost: "bg-transparent text-emerald-700 hover:bg-emerald-100"
    };

    return (
      <button ref={ref} className={clsx(base, palette[variant], className)} {...props} />
    );
  }
);
Button.displayName = "Button";
