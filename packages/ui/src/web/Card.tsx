// Web Card (Ledger): white, 1 px line, radius 12, padding 16. A className may change the padding.
import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export type CardProps = HTMLAttributes<HTMLDivElement>;

export function Card({ className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "box-border rounded-card border border-border-default bg-bg-surface p-4 font-sans text-text-primary",
        className,
      )}
      {...props}
    />
  );
}
