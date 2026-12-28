import { t } from "../../../i18n";
import { AppLink, buttonStyle, EmptyState, PageHeader, text } from "../../ui";
import { NAV_SECTIONS, type SectionKey } from "../nav";

/** A section whose page is not built yet: its name and "Coming soon" (approved parts only). */
export function ComingSoonPage({ section }: { section: SectionKey }) {
  const { labelKey, icon } = NAV_SECTIONS.find((item) => item.key === section) ?? NAV_SECTIONS[0];
  return (
    <>
      <PageHeader title={t(labelKey)} />
      <EmptyState icon={icon} title={t("comingSoon.title")} body={t("comingSoon.body")} />
    </>
  );
}

/** Unknown URL inside the shell (system-not-found-404.png). */
export function NotFoundPage() {
  return (
    <section
      className="on-page"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "var(--space-md)",
        paddingBlock: "var(--space-xxxl)",
        textAlign: "center",
      }}
    >
      <p style={{ ...text("title1"), margin: 0, color: "var(--color-accent)" }}>404</p>
      <h1 style={{ ...text("title1"), margin: 0, color: "var(--color-ink)" }}>
        {t("notFound.title")}
      </h1>
      <p style={{ ...text("callout"), margin: 0, color: "var(--color-ink-muted)" }}>
        {t("notFound.body")}
      </p>
      <AppLink href="/" style={buttonStyle("accent")}>
        {t("notFound.action")}
      </AppLink>
    </section>
  );
}
