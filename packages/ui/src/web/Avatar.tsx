// Web Avatar (Figma 287:36): initials on a soft tint that stays the same for a person.
import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export type AvatarSize = "sm" | "md" | "lg";

export type AvatarProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** The person's name: read aloud, and its first letters are shown. */
  name: string;
  /** sm 24 px, md 32 px, lg 40 px. */
  size?: AvatarSize;
};

const SIZES: Record<AvatarSize, string> = {
  sm: "size-6 text-[10px] font-[600]",
  md: "size-8 text-caption font-[600]",
  lg: "size-10 text-label",
};

// Text and tint pairs are in @jovi/tokens contrast-pairs.ts. No red: it reads as an error.
const TINTS = [
  "bg-bg-selected text-text-secondary",
  "bg-status-info-bg text-status-info",
  "bg-status-success-bg text-status-success",
  "bg-status-warning-bg text-status-warning",
] as const;

/** First letters of the first two words: "Dana Rosen" -> "DR". */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toUpperCase();
}

function tintOf(name: string): string {
  let sum = 0;
  for (const char of name) sum += char.codePointAt(0) ?? 0;
  return TINTS[sum % TINTS.length] ?? TINTS[0];
}

export function Avatar({ name, size = "md", className, ...props }: AvatarProps) {
  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-sans",
        SIZES[size],
        tintOf(name),
        className,
      )}
      {...props}
    >
      <span aria-hidden="true">{initials(name)}</span>
    </span>
  );
}
