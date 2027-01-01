// Phone ShareChoices (design/v4/invite-tech/phone-invite-whatsapp.png): follow a share set elsewhere,
// or a custom whole percent with − and +. The invite form, Owner job's and Job types' share sheets
// use it (B187, B299, B480). The caller picks the words and keeps the rules; this draws them.
import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { GroupCard } from "./GroupCard";
import { PickDot } from "./PickDot";

export type ShareChoice = "follow" | "custom";

export interface ShareChoicesProps {
  /** Shows above the choices and names the group. */
  label?: string;
  /** The share set elsewhere; no detail: only the label shows. */
  follow: { label: string; detail?: string | null; picked: boolean };
  /** less and more: what a screen reader says for − and +. */
  custom: {
    label: string;
    hint: string;
    picked: boolean;
    percent: number;
    less: string;
    more: string;
  };
  onPick: (choice: ShareChoice) => void;
  onStep: (step: 1 | -1) => void;
  /** While a save is on its way. */
  disabled?: boolean;
}

export function ShareChoices({
  label,
  follow,
  custom,
  onPick,
  onStep,
  disabled = false,
}: ShareChoicesProps) {
  const isNew = useNewGroups();
  const choices = [
    <Choice
      key="follow"
      label={follow.label}
      line={follow.detail ?? null}
      picked={follow.picked}
      disabled={disabled}
      onPress={() => onPick("follow")}
    />,
    <Choice
      key="custom"
      label={custom.label}
      line={custom.hint}
      picked={custom.picked}
      disabled={disabled}
      onPress={() => onPick("custom")}
    >
      {custom.picked ? (
        <View
          className={`ms-auto flex-row items-center px-1.5 ${isNew ? "rounded-full bg-bg-selected" : ""}`}
        >
          <Step sign="−" name={custom.less} disabled={disabled} onPress={() => onStep(-1)} />
          <Text
            aria-live="polite"
            className="min-w-11 text-center font-sans text-title tabular-nums text-text-primary"
          >
            {`${custom.percent}%`}
          </Text>
          <Step sign="+" name={custom.more} disabled={disabled} onPress={() => onStep(1)} />
        </View>
      ) : null}
    </Choice>,
  ];
  return (
    <View
      role="radiogroup"
      aria-label={label}
      className={`gap-2 ${disabled ? "opacity-50" : "opacity-100"}`}
    >
      {label && !isNew ? (
        <Text aria-hidden className="font-sans text-label font-[500] text-text-secondary">
          {label}
        </Text>
      ) : null}
      {isNew ? <GroupCard title={label}>{choices}</GroupCard> : choices}
    </View>
  );
}

type ChoiceProps = {
  label: string;
  line: string | null;
  picked: boolean;
  disabled: boolean;
  onPress: () => void;
  /** Beside the radio, not in it: a radio is read as one thing. It goes under when narrow. */
  children?: ReactNode;
};

function Choice({ label, line, picked, disabled, onPress, children }: ChoiceProps) {
  const [pressed, setPressed] = useState(false);
  const isNew = useNewGroups();
  const box = isNew
    ? "pe-4"
    : `rounded-card border ${picked ? "border-border-brand" : "border-border-default"}`;
  return (
    <View
      className={`flex-row flex-wrap items-center ${box} ${pressed ? "bg-bg-selected" : "bg-bg-surface"}`}
    >
      {/* `aria-checked`: react-native-web, which the tests draw with, drops `accessibilityState`. */}
      <Pressable
        role="radio"
        aria-checked={picked}
        aria-disabled={disabled}
        disabled={disabled}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        className={`min-h-12 shrink grow basis-40 flex-row items-center gap-3 py-3 ${isNew ? "px-4" : "px-3.5"}`}
      >
        {isNew ? null : (
          <View
            aria-hidden
            className={`size-[18px] shrink-0 rounded-full bg-bg-surface ${picked ? "border-[5px] border-fg-brand" : "border-[1.5px] border-border-strong"}`}
          />
        )}
        <View className="min-w-0 flex-1">
          <Text
            className={`font-sans ${isNew ? "text-body font-[600]" : "text-body-small font-[500]"} text-text-primary`}
          >
            {label}
          </Text>
          {line ? (
            <Text className="font-sans text-body-small text-text-tertiary">{line}</Text>
          ) : null}
        </View>
      </Pressable>
      {children}
      {isNew ? (
        // The row beside it is the radio a screen reader finds.
        <Pressable
          aria-hidden
          accessible={false}
          disabled={disabled}
          onPress={onPress}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          className="ps-3"
        >
          <PickDot isPicked={picked} />
        </Pressable>
      ) : null}
    </View>
  );
}

type StepProps = { sign: string; name: string; disabled: boolean; onPress: () => void };

function Step({ sign, name, disabled, onPress }: StepProps) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      role="button"
      aria-label={name}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`size-11 items-center justify-center rounded-full ${pressed ? "bg-bg-brand-subtle" : "bg-transparent"}`}
    >
      <Text className="font-sans text-heading-2 text-text-link">{sign}</Text>
    </Pressable>
  );
}
