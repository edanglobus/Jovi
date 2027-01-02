// The tech share: business default, or a whole percent only for this tech with − and + (F4). Moved
// down from the tech panel for the invite form (B479).
import { type ReactNode, useId } from "react";
import { PercentStepper } from "./PercentStepper";
import type { ShareChoice } from "./share-choice";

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
    <div className="share-choice">
      <label>
        <input type="radio" name={group} checked={picked} disabled={disabled} onChange={onPick} />
        <span className="share-choice-words">
          <strong>{title}</strong> {line === null ? null : <span>{line}</span>}
        </span>
      </label>
      {children}
    </div>
  );
}

export type ShareChoicesProps = {
  /** One white card with a line between the two, on the gray of a form. */
  isCard?: boolean;
  defaultTitle: string;
  customTitle: string;
  choice: ShareChoice | null;
  defaultLine: string | null;
  customLine: string;
  disabled?: boolean;
  onPickDefault: () => void;
  onPickCustom: () => void;
  onStep: (delta: number) => void;
};

export function ShareChoices({
  isCard = false,
  defaultTitle,
  customTitle,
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
    <div className="share-choices" data-card={isCard || undefined}>
      <Choice
        group={group}
        picked={choice?.kind === "default"}
        disabled={disabled}
        onPick={onPickDefault}
        title={defaultTitle}
        line={defaultLine}
      />
      <Choice
        group={group}
        picked={custom !== null}
        disabled={disabled}
        onPick={onPickCustom}
        title={customTitle}
        line={customLine}
      >
        {custom === null ? null : (
          <span className="share-choice-stepper">
            <PercentStepper percent={custom} onStep={onStep} disabled={disabled} />
          </span>
        )}
      </Choice>
    </div>
  );
}
