// "About" on Help (B328, design v0-release/web-help): Terms and Privacy once they are live, and the
// version of this build.
import { LEGAL_PAGES, versionText } from "@jovi/shared";
import { GroupCard, ListRow } from "@jovi/ui/web";
import { appBuild } from "../../../build-info";
import { t } from "../../../i18n";
import { Icon, text } from "../../ui";

/** A new tab, so the feedback being typed stays. */
function LegalRow({ label, href }: { label: string; href: string }) {
  return (
    <li style={{ borderBlockStart: "1px solid var(--color-separator)" }}>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        style={{
          ...text("callout"),
          display: "flex",
          alignItems: "center",
          gap: "var(--space-md)",
          padding: "var(--space-md) var(--space-xxl)",
          color: "var(--color-text-primary)",
          fontWeight: 500,
          textDecoration: "none",
        }}
      >
        <Icon name="arrow-up-right" color="var(--color-fg-icon)" />
        {label}
      </a>
    </li>
  );
}

export function AboutCard() {
  const { version, commit } = appBuild();
  return (
    <GroupCard title={t("settings.help.about")}>
      {LEGAL_PAGES.areLive ? (
        <>
          <LegalRow label={t("settings.help.terms")} href={LEGAL_PAGES.terms} />
          <LegalRow label={t("settings.help.privacy")} href={LEGAL_PAGES.privacy} />
        </>
      ) : null}
      <ListRow
        title={t("settings.help.version")}
        end={
          <span style={{ ...text("callout"), color: "var(--color-text-secondary)" }}>
            {versionText(version, commit)}
          </span>
        }
      />
    </GroupCard>
  );
}
