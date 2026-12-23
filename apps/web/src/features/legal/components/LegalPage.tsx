import { DEFAULT_LOCALE, formatDate, LEGAL_DETAILS, LEGAL_PAGES } from "@jovi/shared";
import { TextLink, TextPage } from "@jovi/ui/web";
import { Fragment, useEffect } from "react";
import { getConfig } from "../../../config";
import { t } from "../../../i18n";
import { AppLogo } from "../../brand";
import type { LegalBlock, LegalText } from "../content/legal-text";

type Page = "terms" | "privacy";

const titleOf = (page: Page) =>
  t(page === "terms" ? "legal.termsOfService" : "legal.privacyPolicy");

const updatedOn = (page: Page) =>
  formatDate(`${LEGAL_PAGES.updated[page]}T00:00:00Z`, {
    locale: DEFAULT_LOCALE,
    timeZone: "UTC",
    show: "longDate",
  });

/** Words between `**` are strong: every second part. */
function Words({ children }: { children: string }) {
  return children.split("**").map((part, index) =>
    // biome-ignore lint/suspicious/noArrayIndexKey: fixed text, never moved
    index % 2 ? <strong key={index}>{part}</strong> : part,
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === "string") {
    return (
      <p>
        <Words>{block}</Words>
      </p>
    );
  }
  if ("email" in block) {
    return (
      <p>
        {block.before} <TextLink href={`mailto:${block.email}`}>{block.email}</TextLink>
      </p>
    );
  }
  return (
    <ul>
      {block.list.map((line) => (
        <li key={line}>
          <Words>{line}</Words>
        </li>
      ))}
    </ul>
  );
}

/** One legal page: fixed words, nothing asked of the API (B325). */
export function LegalPage({ page, text }: { page: Page; text: LegalText }) {
  const title = titleOf(page);
  useEffect(() => {
    const before = document.title;
    document.title = t("legal.tabTitle", { page: title });
    return () => {
      document.title = before;
    };
  }, [title]);
  const other = page === "terms" ? "privacy" : "terms";
  const { intro, sections } = text({
    ...LEGAL_DETAILS,
    supportEmail: getConfig().EXPO_PUBLIC_SUPPORT_EMAIL ?? null,
  });
  return (
    <TextPage
      logo={<AppLogo />}
      title={title}
      note={t("legal.updated", { date: updatedOn(page) })}
      foot={<TextLink href={LEGAL_PAGES[other]}>{titleOf(other)}</TextLink>}
    >
      {[{ title: null, blocks: intro }, ...sections].map((section) => (
        <Fragment key={section.title}>
          {section.title ? <h2>{section.title}</h2> : null}
          {section.blocks.map((block, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed text, never moved
            <Block key={index} block={block} />
          ))}
        </Fragment>
      ))}
    </TextPage>
  );
}
