// Web Logo (Ledger v4.4): the brand square with the first letter and the word. Brand blue only here.
import { cn } from "./cn";

export type LogoProps = {
  /** The word, "jovi". Read once. */
  label: string;
  /** The square only; the word stays for screen readers. */
  collapsed?: boolean;
};

export function Logo({ label, collapsed = false }: LogoProps) {
  return (
    <span className="m-0 inline-flex items-center gap-2.5 font-sans">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-control bg-fg-brand text-title text-text-on-action"
      >
        {Array.from(label)[0] ?? ""}
      </span>
      <span className={cn("text-title text-text-primary", collapsed && "sr-only")}>{label}</span>
    </span>
  );
}
