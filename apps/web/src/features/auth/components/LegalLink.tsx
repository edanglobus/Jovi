import { LEGAL_PAGES } from "@jovi/shared";
import { TextLink } from "@jovi/ui/web";

/** Opens Terms or Privacy in a new tab, so a half-filled form stays (B325). */
export function LegalLink({ page, children }: { page: "terms" | "privacy"; children: string }) {
  return (
    <TextLink href={LEGAL_PAGES[page]} target="_blank" rel="noreferrer">
      {children}
    </TextLink>
  );
}
