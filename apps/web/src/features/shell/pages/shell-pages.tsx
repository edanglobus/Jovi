import { ButtonLink, PageHeader as PageCardHeader } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { LostScene } from "../../brand";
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

function NobodyHere() {
  return (
    <div style={{ display: "grid", gap: "var(--space-sm)" }}>
      <PageCardHeader title={t("notFound.nobody")} subtitle={t("notFound.body")} />
      <div style={{ marginBlockEnd: "var(--space-lg)" }}>
        <ButtonLink href="/" icon="home" render={<AppLink href="/">{t("notFound.today")}</AppLink>}>
          {t("notFound.today")}
        </ButtonLink>
      </div>
      <LostScene />
    </div>
  );
}

/** Unknown URL inside the shell (system-not-found-404.png). */
export function NotFoundPage() {
  if (useIsNewLook()) return <NobodyHere />;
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
