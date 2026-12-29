import type { GetStarted, GetStartedStepKey } from "@jovi/shared";
import { Button, ButtonLink, Card, ProgressBar, StepTile } from "@jovi/ui/web";
import { type CSSProperties, useId } from "react";
import { t } from "../../../i18n";
import { MascotPeek } from "../../brand";
import { AppLink, text } from "../../ui";
import { getStartedText, type StepOpens, type StepText } from "../get-started";
import { useHideGetStarted } from "../hooks/use-get-started";

const head: CSSProperties = {
  display: "flex",
  alignItems: "start",
  justifyContent: "space-between",
  gap: "var(--space-lg)",
};
const line: CSSProperties = {
  ...text("callout"),
  margin: 0,
  marginBlockStart: "var(--space-xs)",
  color: "var(--color-text-tertiary)",
};
// Quiet: gray words with no line around them.
const quiet: CSSProperties = { borderColor: "transparent", boxShadow: "none" };

function Step({
  step,
  opens,
  onNewJob,
}: {
  step: StepText;
  opens: StepOpens;
  onNewJob: () => void;
}) {
  const { icon, mark, title, line: about, done, next } = step;
  const tile = { icon, mark, title, line: about, done };
  if (done || opens === null) return <StepTile {...tile} />;
  if (next) {
    return (
      <StepTile
        {...tile}
        action={<StartButton title={title} opens={opens} onNewJob={onNewJob} />}
      />
    );
  }
  if (opens === "new_job") return <StepTile {...tile} onOpen={onNewJob} />;
  const { href } = opens;
  return <StepTile {...tile} href={href} render={<AppLink href={href}>{title}</AppLink>} />;
}

const oneLine: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "var(--space-sm) var(--space-lg)",
};

/** Start of the next step, as a small button. */
function StartButton({
  title,
  opens,
  onNewJob,
}: {
  title: string;
  opens: Exclude<StepOpens, null>;
  onNewJob: () => void;
}) {
  const start = t("dashboard.getStarted.start");
  const look = {
    variant: "secondary",
    size: "sm",
    "aria-label": t("dashboard.getStarted.startStep", { title }),
  } as const;
  if (opens === "new_job") {
    return (
      <Button {...look} onClick={onNewJob}>
        {start}
      </Button>
    );
  }
  return (
    <ButtonLink {...look} href={opens.href} render={<AppLink href={opens.href}>{start}</AppLink>}>
      {start}
    </ButtonLink>
  );
}

type GetStartedProps = {
  businessId: string;
  started: GetStarted;
  opensOf: (key: GetStartedStepKey) => StepOpens;
  onNewJob: () => void;
};

/** The checklist as one line, once there are jobs to look at (B950). `key` as the card. */
export function GetStartedLine({ businessId, started, opensOf, onNewJob }: GetStartedProps) {
  const titleId = useId();
  const { hide, hiding, failed } = useHideGetStarted(businessId);
  const next = getStartedText(started, (key) => opensOf(key) !== null).steps.find(
    (step) => step.next,
  );
  const opens = next ? opensOf(next.key) : null;
  const count = t("dashboard.getStarted.count", {
    done: started.doneCount,
    total: started.steps.length,
  });
  return (
    <section aria-labelledby={titleId}>
      <Card style={{ padding: "var(--space-md) var(--space-lg)" }}>
        <div style={oneLine}>
          <div style={{ flex: "1 1 min(200px, 45%)", minInlineSize: 0 }}>
            <h2
              id={titleId}
              style={{ ...text("headline"), margin: 0, color: "var(--color-text-primary)" }}
            >
              {t("dashboard.getStarted")}
            </h2>
            <p style={{ ...line, marginBlockStart: 0 }}>
              {next ? t("dashboard.getStarted.next", { count, title: next.title }) : count}
            </p>
          </div>
          <div style={{ display: "flex", gap: "var(--space-xs)" }}>
            {next && opens ? (
              <StartButton title={next.title} opens={opens} onNewJob={onNewJob} />
            ) : null}
            <Button variant="secondary" size="sm" style={quiet} aria-busy={hiding} onClick={hide}>
              {t("dashboard.getStarted.hide")}
            </Button>
          </div>
        </div>
        {failed ? <HideFailed /> : null}
      </Card>
    </section>
  );
}

const HideFailed = () => (
  <p role="alert" style={{ ...line, color: "var(--color-danger)" }}>
    {t("dashboard.getStarted.hideFailed")}
  </p>
);

/** The new owner's checklist above the day (B330). Mount it with `key={businessId}`. */
export function GetStartedCard({ businessId, started, opensOf, onNewJob }: GetStartedProps) {
  const titleId = useId();
  const { hide, hiding, failed } = useHideGetStarted(businessId);
  const words = getStartedText(started, (key) => opensOf(key) !== null);
  return (
    <section aria-labelledby={titleId}>
      <MascotPeek>
        <Card style={{ padding: "var(--space-xl)", borderRadius: "var(--radius-sheet)" }}>
          <div style={head}>
            <div>
              <h2
                id={titleId}
                style={{ ...text("headline"), margin: 0, color: "var(--color-text-primary)" }}
              >
                {t("dashboard.getStarted")}
              </h2>
              <p style={line}>{words.line}</p>
            </div>
            <Button variant="secondary" size="sm" style={quiet} aria-busy={hiding} onClick={hide}>
              {t("dashboard.getStarted.hide")}
            </Button>
          </div>
          {failed ? <HideFailed /> : null}
          <div style={{ marginBlock: "var(--space-lg)" }}>
            <ProgressBar
              label={t("dashboard.getStarted")}
              value={started.doneCount}
              max={started.steps.length}
            />
          </div>
          <ol
            style={{
              display: "grid",
              // All five in a row from a 1280 px window (with a 15 px scrollbar too), fewer when narrower.
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))",
              gap: "var(--space-md)",
              margin: 0,
              padding: 0,
            }}
          >
            {words.steps.map((step) => (
              <Step key={step.key} step={step} opens={opensOf(step.key)} onNewJob={onNewJob} />
            ))}
          </ol>
        </Card>
      </MascotPeek>
    </section>
  );
}
