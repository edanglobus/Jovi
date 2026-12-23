// The tech share: business default, or a whole percent only for this tech with − and + (F4). Moved
// down from the tech panel for the invite form (B479).
import { type CSSProperties, type ReactNode, useId } from "react";
import { t } from "../../i18n";
import { PercentStepper } from "./PercentStepper";
import type { ShareChoice } from "./share-choice";
import { muted } from "./styles";

const choiceStyle = (picked: boolean): CSSProperties => ({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "var(--space-md)",
  padding: "var(--space-md) var(--space-lg)",
  borderRadius: "var(--radius-md)",
  border: `1px solid ${picked ? "var(--color-accent)" : "var(--color-separator)"}`,
});
const stepperStyle: CSSProperties = {
  padding: "var(--space-xs) var(--space-sm)",
  border: "1px solid var(--color-separator)",
  borderRadius: "var(--radius-full)",
};

function Choice({
  group,
  picked,
  disabled,
  onPick,
  title,
  line,
  children,
}: {
  group: string;
  picked: boolean;
  disabled: boolean;
  onPick: () => void;
  title: string;
  line: string | null;
  children?: ReactNode;
}) {
  return (
    <div style={{ ...choiceStyle(picked), opacity: disabled ? 0.6 : 1 }}>
      <label style={{ display: "flex", gap: "var(--space-md)", alignItems: "center", flex: 1 }}>
        <input
          type="radio"
          name={group}
          checked={picked}
          disabled={disabled}
          onChange={onPick}
          style={{ accentColor: "var(--color-accent)" }}
        />
        <span style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontWeight: 500 }}>{title}</span>{" "}
          {line === null ? null : <span style={muted}>{line}</span>}
        </span>
      </label>
      {children}
    </div>
  );
}

export type ShareChoicesProps = {
  /** Whose own share: "Only for Luis". */
  name: string;
  choice: ShareChoice | null;
  defaultLine: string | null;
  customLine: string;
  disabled?: boolean;
  onPickDefault: () => void;
  onPickCustom: () => void;
  onStep: (delta: number) => void;
};

export function ShareChoices({
  name,
  choice,
  defaultLine,
  customLine,
  disabled = false,
  onPickDefault,
  onPickCustom,
  onStep,
}: ShareChoicesProps) {
  // Its own group: a tech's panel can be open under the invite form.
  const group = useId();
  const custom = choice?.kind === "custom" ? choice.percent : null;
  return (
    <div
      style={{
        display: "grid",
        // One under the other in a panel; setup's page sets them side by side.
        gridTemplateColumns: "var(--share-choices, minmax(0, 1fr))",
        gap: "var(--space-md)",
      }}
    >
      <Choice
        group={group}
        picked={choice?.kind === "default"}
        disabled={disabled}
        onPick={onPickDefault}
        title={t("team.member.default")}
        line={defaultLine}
      />
      <Choice
        group={group}
        picked={custom !== null}
        disabled={disabled}
        onPick={onPickCustom}
        title={t("team.member.custom", { name })}
        line={customLine}
      >
        {custom === null ? null : (
          <span style={stepperStyle}>
            <PercentStepper percent={custom} onStep={onStep} disabled={disabled} />
          </span>
        )}
      </Choice>
    </div>
  );
}
