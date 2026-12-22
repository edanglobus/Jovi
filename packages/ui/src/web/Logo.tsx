// Web Logo (Ledger v4.4): the brand square with the first letter and the word. Brand blue only here.
import { cn } from "./cn";

export type LogoProps = {
  /** The word, "Servlex". Read once. */
  label: string;
  /** The square only; the word stays for screen readers. */
  collapsed?: boolean;
  /** The app icon's picture in place of the plain square. */
  mark?: string;
};

export function Logo({ label, collapsed = false, mark }: LogoProps) {
  return (
    <span className="m-0 inline-flex items-center gap-2.5 font-sans">
      {mark ? (
        <img src={mark} alt="" width={36} height={36} className="shrink-0" />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-control bg-fg-brand text-title text-text-on-action"
        >
          {Array.from(label)[0] ?? ""}
        </span>
      )}
      <span className={cn("text-title text-text-primary", collapsed && "sr-only")}>{label}</span>
    </span>
  );
}
