// Phone ShareChoices (design/v4/invite-tech/phone-invite-whatsapp.png): follow a share set elsewhere,
// or a custom whole percent with − and +. The invite form, Owner job's and Job types' share sheets
// use it (B187, B299, B480). The caller picks the words and keeps the rules; this draws them.
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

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
}

export function ShareChoices({ label, follow, custom, onPick, onStep }: ShareChoicesProps) {
  return (
    <View role="radiogroup" aria-label={label} className="gap-2">
      {label ? (
        <Text aria-hidden className="font-sans text-label font-[500] text-text-secondary">
          {label}
        </Text>
      ) : null}
      <Choice
        label={follow.label}
        line={follow.detail ?? null}
        picked={follow.picked}
        onPress={() => onPick("follow")}
      />
      <Choice
        label={custom.label}
        line={custom.hint}
        picked={custom.picked}
        onPress={() => onPick("custom")}
      >
        {custom.picked ? (
          <View className="ms-auto flex-row items-center pe-2">
            <Step sign="−" name={custom.less} onPress={() => onStep(-1)} />
            <Text
              aria-live="polite"
              className="min-w-14 text-center font-sans text-title tabular-nums text-text-primary"
            >
              {`${custom.percent}%`}
            </Text>
            <Step sign="+" name={custom.more} onPress={() => onStep(1)} />
          </View>
        ) : null}
      </Choice>
    </View>
  );
}

type ChoiceProps = {
  label: string;
  line: string | null;
  picked: boolean;
  onPress: () => void;
  /** Beside the radio, not in it: a radio is read as one thing. It goes under when narrow. */
  children?: ReactNode;
};

function Choice({ label, line, picked, onPress, children }: ChoiceProps) {
  return (
    <View
      className={`min-h-16 flex-row flex-wrap items-center rounded-card border bg-bg-surface ${picked ? "border-border-brand" : "border-border-default"}`}
    >
      {/* `aria-checked`: react-native-web, which the tests draw with, drops `accessibilityState`. */}
      <Pressable
        role="radio"
        aria-checked={picked}
        onPress={onPress}
        className="min-h-16 shrink grow basis-36 flex-row items-center gap-3 px-3.5 py-2.5"
      >
        <View
          aria-hidden
          className={`size-[18px] shrink-0 rounded-full bg-bg-surface ${picked ? "border-[5px] border-fg-brand" : "border-[1.5px] border-border-strong"}`}
        />
        <View className="min-w-0 flex-1">
          <Text className="font-sans text-body-small font-[500] text-text-primary">{label}</Text>
          {line ? (
            <Text className="font-sans text-body-small text-text-tertiary">{line}</Text>
          ) : null}
        </View>
      </Pressable>
      {children}
    </View>
  );
}

function Step({ sign, name, onPress }: { sign: string; name: string; onPress: () => void }) {
  return (
    <Pressable
      role="button"
      aria-label={name}
      onPress={onPress}
      className="size-11 items-center justify-center"
    >
      <Text className="font-sans text-heading-2 text-text-link">{sign}</Text>
    </Pressable>
  );
}
