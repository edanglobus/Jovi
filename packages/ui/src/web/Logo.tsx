// Web Logo (Ledger v4.4): the app icon and the word.
import { cn } from "./cn";

export type LogoProps = {
  /** The word, "Servlex". Read once. */
  label: string;
  /** The app icon's picture. */
  mark: string;
  /** The icon only; the word stays for screen readers. */
  collapsed?: boolean;
};

export function Logo({ label, mark, collapsed = false }: LogoProps) {
  return (
    <span className="m-0 inline-flex items-center gap-2.5 font-sans">
      <img src={mark} alt="" width={36} height={36} className="shrink-0" />
      <span className={cn("text-title text-text-primary", collapsed && "sr-only")}>{label}</span>
    </span>
  );
}
