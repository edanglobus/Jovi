import { ButtonLink } from "@jovi/ui/web";
import { AppLink } from "../../ui";

/** A link beside the month menus, with the secondary Button's look. */
export function PageLink({ href, children }: { href: string; children: string }) {
  return (
    <ButtonLink href={href} variant="secondary" render={<AppLink href={href}>{children}</AppLink>}>
      {children}
    </ButtonLink>
  );
}
