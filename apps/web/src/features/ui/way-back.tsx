// The links over a page's title. They stand on a background's own color (B673), where the link blue
// is too weak to read (4.1 to 1), so they take the text colors.
import { TextLink } from "@jovi/ui/web";
import { t } from "../../i18n";
import { AppLink } from "./link";

/** The way back to the page this one belongs to. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <TextLink
      href={href}
      icon="chevron-back"
      className="text-text-secondary"
      render={<AppLink href={href}>{label}</AppLink>}
    >
      {label}
    </TextLink>
  );
}

/** "Jobs" before a job's number. */
export function JobsLink() {
  return (
    <AppLink
      href="/jobs"
      style={{ color: "var(--color-text-primary)", textDecoration: "underline" }}
    >
      {t("nav.jobs")}
    </AppLink>
  );
}
