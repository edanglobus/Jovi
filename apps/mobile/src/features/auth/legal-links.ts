// "By continuing, you agree..." with its two links on Welcome and create account, as plain data
// (B325). Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages
import { legalUrls } from "@jovi/shared";
import { t } from "../../i18n";

export interface LegalLinksView {
  sentence: string;
  /** The sentence's words before each link, for a page that has the links inside it. */
  words: string[];
  links: { label: string; url: string }[];
  /** The browser didn't open: says so and names the address. */
  failed: string | null;
}

export function createLegalLinks(deps: {
  apiUrl: string | undefined;
  /** Rejects when no app opens it. */
  openUrl: (url: string) => Promise<unknown>;
}) {
  const listeners = new Set<() => void>();
  let failedUrl: string | null = null;
  const setFailedUrl = (next: string | null) => {
    failedUrl = next;
    for (const listener of listeners) listener();
  };

  return {
    /** Null: the pages are not live or this build has no API address. */
    view(): LegalLinksView | null {
      const urls = legalUrls(deps.apiUrl);
      if (!urls) return null;
      return {
        sentence: t("auth.legal.agree"),
        words: [t("auth.legal.agreeTo"), t("auth.legal.andThe")],
        links: [
          { label: t("auth.legal.terms"), url: urls.terms },
          { label: t("auth.legal.privacy"), url: urls.privacy },
        ],
        failed: failedUrl ? t("auth.legal.failed", { url: failedUrl }) : null,
      };
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async open(url: string): Promise<void> {
      setFailedUrl(null);
      try {
        await deps.openUrl(url);
      } catch {
        setFailedUrl(url);
      }
    },
  };
}
