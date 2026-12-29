// Help (B328, design v0-release/web-help): common questions, contact and About.
import { helpQuestions } from "@jovi/shared";
import { DisclosureRow, GroupCard } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useBusinesses } from "../../auth";
import { AboutCard } from "../components/AboutCard";
import { ContactCard } from "../components/ContactCard";
import { SettingsHeader } from "../components/SettingsHeader";
import { ANSWER_PARAMS } from "../help";

export function HelpPage() {
  const isNewLook = useIsNewLook();
  const questions = helpQuestions("web", useBusinesses());
  return (
    <>
      <SettingsHeader picked="help" />
      <div
        style={{
          display: "grid",
          // Side by side from about 700 px, else one under the other.
          gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))",
          alignItems: "start",
          gap: "var(--space-xl)",
        }}
      >
        <GroupCard title={t("settings.help.questions")}>
          {questions.map((key) => (
            <DisclosureRow
              key={key}
              question={t(`settings.help.q.${key}`)}
              answer={t(`settings.help.a.${key}`, ANSWER_PARAMS)}
            />
          ))}
        </GroupCard>
        <div style={{ display: "grid", gap: "var(--space-xl)", minInlineSize: 0 }}>
          <ContactCard isNewLook={isNewLook} />
          <AboutCard />
        </div>
      </div>
    </>
  );
}
