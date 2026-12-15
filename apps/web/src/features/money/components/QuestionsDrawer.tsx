import type { FixRequest } from "@jovi/shared";
import { t } from "../../../i18n";
import { Button, cardStyle, Drawer, muted, text } from "../../ui";
import type { QuestionsView } from "../hooks/use-questions";
import { askBlock, questionsTitle } from "../questions";

function Ask({ ask, timeZone, name }: { ask: FixRequest; timeZone: string; name: boolean }) {
  const block = askBlock(ask, timeZone);
  return (
    <article data-ask style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
      {name ? <h3 style={{ ...text("headline"), margin: 0 }}>{block.name}</h3> : null}
      <p style={{ ...text("subhead"), ...muted, margin: 0 }}>{block.detail}</p>
      <section style={cardStyle}>
        <h4 style={{ ...text("headline"), margin: 0 }}>{t("money.questions.note")}</h4>
        <p style={{ ...text("body"), margin: 0, color: "var(--color-ink)" }}>{block.note}</p>
        <p style={{ ...text("caption"), ...muted, margin: 0 }}>{block.reason}</p>
      </section>
    </article>
  );
}

/** Every open ask, newest first (design Payroll / Dispute / Drawer). Read only: no answer yet. */
export function QuestionsDrawer({
  questions,
  timeZone,
  onClose,
}: {
  questions: QuestionsView;
  timeZone: string | null;
  onClose: () => void;
}) {
  const { asks } = questions;
  if (!asks || asks.length === 0 || timeZone === null) return null;
  const { title, names } = questionsTitle(asks);
  return (
    <Drawer open title={title} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xl)" }}>
        {asks.map((one) => (
          <Ask key={one.id} ask={one} timeZone={timeZone} name={names} />
        ))}
        {questions.moreFailed ? (
          <span role="alert" style={muted}>
            {t("money.questions.moreError")}
          </span>
        ) : null}
        {questions.hasMore ? (
          <Button variant="ghost" onPress={questions.onMore}>
            {t("money.questions.more")}
          </Button>
        ) : null}
      </div>
    </Drawer>
  );
}
