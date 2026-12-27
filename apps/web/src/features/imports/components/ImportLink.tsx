import { ButtonLink } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { AppLink } from "../../ui";

/** The way to the import of past jobs (B856). */
export function ImportLink({ href, size }: { href: string; size?: "sm" }) {
  const label = t("jobs.import");
  return (
    <ButtonLink
      href={href}
      variant="secondary"
      {...(size && { size })}
      render={<AppLink href={href}>{label}</AppLink>}
    >
      {label}
    </ButtonLink>
  );
}
