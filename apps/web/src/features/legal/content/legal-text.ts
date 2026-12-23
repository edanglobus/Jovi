// The shape of the two long texts, and the words both share (B325). They are plain data loaded with
// their page, not in `en.ts`, which every page loads.
import { type LegalDetails, PRODUCT_NAME } from "@jovi/shared";

/** A paragraph (`**strong**` words allowed), a list of them, or a line that ends in a mail link. */
export type LegalBlock = string | { list: string[] } | { before: string; email: string };

export interface LegalSection {
  title: string;
  blocks: LegalBlock[];
}

/** What a page may name; a null leaves its line or section out. */
export interface LegalFacts extends LegalDetails {
  supportEmail: string | null;
}

export type LegalText = (facts: LegalFacts) => { intro: LegalBlock[]; sections: LegalSection[] };

export const whoWeAre = ({ companyName }: LegalFacts): string =>
  companyName
    ? `${PRODUCT_NAME} is run by ${companyName}. "We" on this page means ${companyName}.`
    : `"We" on this page means the people who run ${PRODUCT_NAME}.`;

export const contact = ({
  companyName,
  postalAddress,
  supportEmail,
}: LegalFacts): LegalSection => ({
  title: "Contact",
  blocks: [
    supportEmail
      ? { before: "Write to us:", email: supportEmail }
      : "Log in, open Help and press Send feedback.",
    ...(companyName && postalAddress ? [`Mail: ${companyName}, ${postalAddress}`] : []),
  ],
});
