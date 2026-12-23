// Terms of Service and Privacy Policy (B325): where the web serves them, and the facts in their
// words. The words are in apps/web/src/features/legal/content.
// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages

/** `areLive` is the one switch: off, no app and no email links to the pages. */
export const LEGAL_PAGES = {
  areLive: true as boolean,
  terms: "/terms",
  privacy: "/privacy",
  /** The day each page's words last changed. Change it with them. */
  updated: { terms: "2026-12-23", privacy: "2026-12-23" },
} as const;

export interface LegalDetails {
  companyName: string | null;
  /** On one line. Shows only with a company name. */
  postalAddress: string | null;
  /** The US state whose law applies, like "Texas". */
  governingState: string | null;
}

/** What only the company's owner can tell (#788). Null leaves its line or section off the pages. */
export const LEGAL_DETAILS: Readonly<LegalDetails> = {
  companyName: null,
  postalAddress: null,
  governingState: null,
};

/** Both full urls. Null: not live, or no public address. The web and the API share it (ADR 0021). */
export function legalUrls(
  origin: string | null | undefined,
): { terms: string; privacy: string } | null {
  if (!LEGAL_PAGES.areLive || !origin) return null;
  const base = origin.replace(/\/+$/, "");
  return { terms: `${base}${LEGAL_PAGES.terms}`, privacy: `${base}${LEGAL_PAGES.privacy}` };
}
