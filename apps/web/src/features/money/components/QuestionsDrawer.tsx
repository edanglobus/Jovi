import type { FixRequest } from "@jovi/shared";
import { Button, Drawer } from "@jovi/ui/web";
import { personName, t } from "../../../i18n";
import { cardStyle, EmptyState, ErrorState, LoadingState, muted, text } from "../../ui";
import type { AcceptView } from "../hooks/use-accept";
import type { QuestionsView } from "../hooks/use-questions";
import { askBlock, questionsDrawerState, questionsTitle } from "../questions";
import { AcceptAsk, AcceptFooter } from "./AcceptAsk";

function Ask({
  ask,
  timeZone,
  name,
  onAccept,
}: {
  ask: FixRequest;
  timeZone: string;
  name: boolean;
  /** Opens this ask's answer view; none when the person may not answer (B241). */
  onAccept?: () => void;
}) {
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
      {onAccept ? (
        <div>
          <Button variant="secondary" size="sm" onClick={() => onAccept()}>
            {t("money.accept.send")}
          </Button>
        </div>
      ) : null}
    </article>
  );
}

/** The drawer body when no ask shows: loading, the error with Try again, or none open. */
function NoAsks({ state, onRetry }: { state: "loading" | "error" | "empty"; onRetry: () => void }) {
  if (state === "loading") return <LoadingState label={t("money.questions.loading")} />;
  if (state === "error") return <ErrorState title={t("money.questions.error")} onRetry={onRetry} />;
  return (
    <EmptyState
      icon="check"
      title={t("money.questions.empty")}
      body={t("money.questions.emptyBody")}
    />
  );
}

/**
 * Every open ask, newest first (design Payroll / Dispute / Drawer), or one ask's answer view
 * (B241: the only ask at once, else the one picked). Read only without the right to answer.
 */
export function QuestionsDrawer({
  questions,
  accept,
  timeZone,
  onClose,
  returnTo,
}: {
  questions: QuestionsView;
  accept: AcceptView;
  timeZone: string | null;
  onClose: () => void;
  returnTo: () => HTMLElement | null;
}) {
  const shared = {
    open: true,
    closeLabel: t("ui.close"),
    returnTo,
    onOpenChange: (open: boolean) => {
      if (!open) onClose();
    },
  };
  const looking = { ...shared, modal: false, subject: "questions" };
  const state = questionsDrawerState(questions, timeZone);
  const { asks } = questions;
  if (state !== "ready" || !asks || timeZone === null) {
    return (
      <Drawer {...looking} title={t("money.questions.titleMany")}>
        <NoAsks state={state === "ready" ? "loading" : state} onRetry={questions.onRetry} />
      </Drawer>
    );
  }
  const { ask } = accept;
  if (ask) {
    return (
      <Drawer
        {...shared}
        subject={ask.id}
        title={t("money.questions.titleOne", { name: personName(ask.techName) })}
        footer={<AcceptFooter accept={accept} onCancel={accept.picked ? accept.onBack : onClose} />}
      >
        <AcceptAsk ask={ask} accept={accept} timeZone={timeZone} />
      </Drawer>
    );
  }
  const { title, names } = questionsTitle(asks);
  return (
    <Drawer {...looking} title={title}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-xl)" }}>
        {asks.map((one) => (
          <Ask
            key={one.id}
            ask={one}
            timeZone={timeZone}
            name={names}
            onAccept={accept.allowed ? () => accept.onPick(one.id) : undefined}
          />
        ))}
        {questions.moreFailed ? (
          <span role="alert" style={muted}>
            {t("money.questions.moreError")}
          </span>
        ) : null}
        {questions.hasMore ? (
          <div>
            <Button variant="tertiary" size="sm" onClick={() => questions.onMore()}>
              {t("money.questions.more")}
            </Button>
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}
