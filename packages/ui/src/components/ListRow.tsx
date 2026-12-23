// Phone ListRow (design/v4/ux-review/phone-owner-today.png): one row of a GroupCard. An icon or an
// avatar, title and line, then what sits at the end; the end moves under the title when narrow.
import { tokens } from "@jovi/tokens";
import { type ReactNode, useState } from "react";
import { Pressable, Text, View, type ViewProps } from "react-native";
import type { IconName } from "../icons/names";
import type { NativeProps } from "../native-props";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";

export type ListRowTone = "neutral" | "warning" | "error";

export type ListRowProps = Omit<NativeProps<ViewProps>, "children"> & {
  title: string;
  line?: string;
  /** The line's color: warning for what can't wait, error for what is late. */
  tone?: ListRowTone;
  /** Before the title. */
  icon?: IconName;
  /** A person's name: their Avatar before the title. */
  avatar?: string;
  /** Money at the end. */
  amount?: string;
  /** Badge or Button. */
  end?: ReactNode;
  /** Opens something. With `end`, only the start and the words are the button. */
  onPress?: () => void;
  /** One choice of a list: the row is a radio, with a check when it is picked. No `end` then. */
  picked?: boolean;
};

const LINE_TONES: Record<ListRowTone, string> = {
  neutral: "text-text-tertiary",
  warning: "text-status-warning",
  error: "text-status-danger",
};

const { icon: iconColor } = tokens.color.semantic.fg;

type PartProps = ViewProps & {
  className: string;
  onPress: (() => void) | undefined;
  picked?: boolean | undefined;
};

/** A button when it has an `onPress`, else a plain view. */
function Part({ onPress, picked, className, ...props }: PartProps) {
  const [pressed, setPressed] = useState(false);
  if (!onPress) return <View {...props} className={className} />;
  return (
    <Pressable
      {...props}
      role={picked === undefined ? "button" : "radio"}
      aria-checked={picked}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`${className} ${pressed ? "bg-bg-selected" : "bg-transparent"}`}
    />
  );
}

/** Decorative: the title already says the name. */
function Start({ icon, avatar }: { icon: IconName | undefined; avatar: string | undefined }) {
  if (!icon && !avatar) return null;
  return (
    <View aria-hidden>
      {avatar ? <Avatar name={avatar} size="lg" /> : null}
      {icon && !avatar ? <Icon name={icon} color={iconColor} /> : null}
    </View>
  );
}

type EndProps = {
  amount: string | undefined;
  end: ReactNode;
  opens: boolean;
  picked: boolean;
};

function End({ amount, end, opens, picked }: EndProps) {
  if (!amount && !end && !opens && !picked) return null;
  return (
    <View className="ms-auto shrink flex-row items-center gap-3 py-1 pe-4">
      {end}
      {amount ? (
        <Text className="font-sans text-body-small font-[500] tabular-nums text-text-primary">
          {amount}
        </Text>
      ) : null}
      {opens ? (
        <View aria-hidden>
          <Icon name="chevron-forward" color={iconColor} />
        </View>
      ) : null}
      {picked ? (
        <View aria-hidden>
          <Icon name="check" color={tokens.color.semantic.text.link} />
        </View>
      ) : null}
    </View>
  );
}

export function ListRow({
  title,
  line,
  tone = "neutral",
  icon,
  avatar,
  amount,
  end,
  onPress,
  picked,
  ...props
}: ListRowProps) {
  // A button inside a button can't be reached by VoiceOver, so with `end` they sit side by side.
  const hasEnd = Boolean(end);
  const wholeRow = hasEnd ? undefined : onPress;
  const wordsOnly = hasEnd ? onPress : undefined;
  // How narrow the words get before the end moves under them; the avatar takes 52 of it.
  const wordsBasis = avatar && hasEnd ? "basis-52" : "basis-40";
  // Said in full, else the avatar's name would be read too.
  const spoken = (parts: (string | undefined)[]) => parts.filter(Boolean).join(", ");
  return (
    <Part
      {...props}
      onPress={wholeRow}
      picked={picked}
      aria-label={wholeRow ? spoken([title, line, amount]) : undefined}
      className="min-h-11 flex-row flex-wrap items-stretch"
    >
      <Part
        onPress={wordsOnly}
        aria-label={wordsOnly ? spoken([title, line]) : undefined}
        className={`min-h-11 shrink grow flex-row items-center gap-3 px-4 py-[11px] ${wordsBasis}`}
      >
        <Start icon={icon} avatar={avatar} />
        <View className="min-w-0 flex-1">
          <Text className="font-sans text-body font-[500] text-text-primary">{title}</Text>
          {line ? (
            <Text className={`font-sans text-body-small ${LINE_TONES[tone]}`}>{line}</Text>
          ) : null}
        </View>
      </Part>
      <End
        amount={amount}
        end={end}
        opens={Boolean(wholeRow) && picked === undefined}
        picked={Boolean(picked)}
      />
    </Part>
  );
}
