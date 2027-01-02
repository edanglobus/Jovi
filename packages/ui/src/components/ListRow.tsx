// Phone ListRow (design/v4/ux-review/phone-owner-today.png): one row of a GroupCard. An icon or an
// avatar, title and line, then what sits at the end; the end moves under the title when narrow.
import { foundPart, type StepColor } from "@jovi/shared";
import { type ReactNode, useState } from "react";
import { Pressable, Text, useWindowDimensions, View, type ViewProps } from "react-native";
import { useNewGroups } from "../group-look";
import type { JobTypeIconName } from "../icons/job-type-names";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import type { NativeProps } from "../native-props";
import { Avatar } from "./Avatar";
import { FoundText } from "./FoundText";
import { Icon } from "./Icon";
import { PickDot } from "./PickDot";

export type ListRowTone = "neutral" | "good" | "warning" | "error";

export type ListRowProps = Omit<NativeProps<ViewProps>, "children"> & {
  title: string;
  /** Said for `title` when that is short for something ("Dani owes $176" of "Dani Lopez owes $176"). */
  spokenTitle?: string;
  /** The start of `title` that stands out ("Grace Kim" of "Grace Kim, Rekey"); the title stays on one line then. */
  lead?: string | undefined;
  line?: string;
  /** When it came, small and gray at the end of the title's line ("2:11 PM"). */
  when?: string | undefined;
  /** What was typed to find this row: that part is blue in the title, else in the line. */
  typed?: string | undefined;
  /** The line's color: good for who is free first, warning for what can't wait, error for what is late. */
  tone?: ListRowTone;
  /** Before the title. */
  icon?: IconName | JobTypeIconName;
  /** The icon is white in a round of this color: what the row is about. */
  iconColor?: StepColor | undefined;
  /** A person's name: their Avatar before the title. */
  avatar?: string;
  /** A small calendar page before the title ("FRI", "25"); `title` is read aloud. */
  date?: { weekday: string; day: string; title: string };
  /** Money at the end. */
  amount?: string;
  /** What a setting is now, gray, before the chevron ("Not set"). */
  value?: string;
  /** The person set that value: it is blue. */
  isSet?: boolean;
  /** For a list of news, whose rows have no chevron: a blue dot at the end, and the word it is read as. */
  news?: { isNew: boolean; word: string };
  /** Badge or Button. */
  end?: ReactNode;
  /** Opens something. With `end`, only the start and the words are the button. */
  onPress?: () => void;
  /** `onPress` is off for now (a call is on its way). */
  disabled?: boolean;
  /** A press opens a sheet over this page, not another page: no chevron. */
  isInPlace?: boolean;
  /** It adds something: a blue plus at the end, no chevron. */
  isAdd?: boolean;
  /** One choice of a list: the row is a radio, with a check when it is picked. No `end` then. */
  picked?: boolean;
  /** With `picked`, something found while typing: a press takes it and the list goes, so it has no dot. */
  isFound?: boolean;
  /** One of several that may be on together: the row is a checkbox, with a square at the end. No `end` then. */
  checked?: boolean;
};

const LINE_TONES: Record<ListRowTone, string> = {
  neutral: "text-text-tertiary",
  good: "text-status-success",
  warning: "text-status-warning",
  error: "text-status-danger",
};

/** The least room the words keep beside the end (`basis-40`), and with an avatar beside a Button (`basis-52`). */
const WORDS = 160;
const WORDS_WITH_AVATAR = 208;

type PartProps = ViewProps & {
  className: string;
  onPress: (() => void) | undefined;
  disabled: boolean;
  picked?: boolean | undefined;
  checked?: boolean | undefined;
};

/** What a screen reader calls the row. */
function roleOf(picked: boolean | undefined, checked: boolean | undefined) {
  if (checked !== undefined) return "checkbox";
  return picked === undefined ? "button" : "radio";
}

/** A button (a radio with `picked`, a checkbox with `checked`) when it has an `onPress`, else a plain view. */
function Part({ onPress, picked, checked, className, disabled, ...props }: PartProps) {
  const [pressed, setPressed] = useState(false);
  if (!onPress) return <View {...props} className={className} />;
  const rest = checked ? "bg-status-info-bg" : "bg-transparent";
  return (
    <Pressable
      {...props}
      role={roleOf(picked, checked)}
      aria-checked={checked ?? picked}
      disabled={disabled}
      aria-disabled={disabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`${className} ${pressed ? "bg-bg-selected" : rest} ${disabled ? "opacity-50" : "opacity-100"}`}
    />
  );
}

type StartProps = {
  icon: IconName | JobTypeIconName | undefined;
  iconColor: StepColor | undefined;
  avatar: string | undefined;
  date: ListRowProps["date"];
};

/** The title already says the name of an icon or avatar; a date has its own words. */
function Start({ icon, iconColor, avatar, date }: StartProps) {
  const colors = useColors();
  if (date) {
    return (
      <View
        accessible
        aria-label={date.title}
        className="min-h-11 min-w-11 items-center justify-center rounded-card bg-bg-selected px-1.5"
      >
        <Text className="font-sans text-caption leading-[16px] font-[600] text-status-danger uppercase">
          {date.weekday}
        </Text>
        <Text className="font-sans text-body leading-[20px] font-[600] tabular-nums text-text-primary">
          {date.day}
        </Text>
      </View>
    );
  }
  if (!icon && !avatar) return null;
  if (icon && iconColor) {
    return (
      <View
        aria-hidden
        className="size-7 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.step[iconColor] }}
      >
        <Icon name={icon} size={16} color={colors.step.on} />
      </View>
    );
  }
  return (
    <View aria-hidden>
      {avatar ? <Avatar name={avatar} size="lg" /> : null}
      {icon && !avatar ? <Icon name={icon} color={colors.fg.icon} /> : null}
    </View>
  );
}

type EndProps = {
  amount: string | undefined;
  value: string | undefined;
  isSet: boolean;
  news: ListRowProps["news"];
  end: ReactNode;
  opens: boolean;
  isAdd: boolean;
  picked: boolean;
  /** The dot of the Servlex look, on every choice. */
  hasDot: boolean;
  checked: boolean | undefined;
};

function Circle({ on }: { on: boolean }) {
  const colors = useColors();
  const corner = useNewGroups() ? "rounded-[7px]" : "rounded-full";
  return (
    <View
      aria-hidden
      className={`size-6 items-center justify-center ${corner} border ${on ? "border-fg-brand bg-fg-brand" : "border-border-strong bg-transparent"}`}
    >
      {on ? <Icon name="check" size={16} color={colors.text.onAction} /> : null}
    </View>
  );
}

function End(props: EndProps) {
  const { amount, value, news, end, opens, isAdd, picked, hasDot, checked } = props;
  const colors = useColors();
  const mark = picked || hasDot || checked !== undefined;
  if (!amount && !value && !news?.isNew && !end && !opens && !isAdd && !mark) return null;
  return (
    <View className="ms-auto shrink flex-row items-center gap-3 py-1 pe-4">
      {end}
      {news?.isNew ? <View aria-hidden className="size-2 rounded-full bg-fg-brand" /> : null}
      {value ? (
        <Text
          className={`shrink font-sans text-body ${props.isSet ? "font-[600] text-text-link" : "text-text-tertiary"}`}
        >
          {value}
        </Text>
      ) : null}
      {amount ? (
        <Text className="font-sans text-body-small font-[500] tabular-nums text-text-primary">
          {amount}
        </Text>
      ) : null}
      {isAdd ? (
        <View aria-hidden>
          <Icon name="plus" color={colors.text.link} />
        </View>
      ) : null}
      {opens ? (
        <View aria-hidden>
          <Icon name="chevron-forward" color={colors.fg.icon} />
        </View>
      ) : null}
      {hasDot ? <PickDot isPicked={picked} /> : null}
      {picked && !hasDot ? (
        <View aria-hidden>
          <Icon name="check" color={colors.text.link} />
        </View>
      ) : null}
      {checked === undefined ? null : <Circle on={checked} />}
    </View>
  );
}

type TitleProps = {
  title: string;
  lead: string | undefined;
  typed: string | undefined;
  /** The title is only a person's name: a long one ends with three dots. */
  isName: boolean;
};

/** With large text the title goes on under itself: nothing is cut then. */
function Title({ title, lead, typed, isName }: TitleProps) {
  const { fontScale } = useWindowDimensions();
  const oneLine = fontScale > 1 ? undefined : 1;
  const look = `font-sans text-body ${useNewGroups() ? "font-[600]" : "font-[500]"} text-text-primary`;
  if (!lead || !title.startsWith(lead)) {
    return (
      <Text numberOfLines={isName ? oneLine : undefined} className={look}>
        <FoundText text={title} typed={typed} />
      </Text>
    );
  }
  return (
    <Text numberOfLines={oneLine} className={look}>
      {lead}
      <Text className="font-[400] text-text-secondary">{title.slice(lead.length)}</Text>
    </Text>
  );
}

type WordsProps = TitleProps & {
  line: string | undefined;
  when: string | undefined;
  tone: ListRowTone;
};

function Words({ line, when, tone, ...title }: WordsProps) {
  const { typed } = title;
  const isInTitle = Boolean(typed && foundPart(title.title, typed));
  return (
    <View className="min-w-0 flex-1">
      {when ? (
        <View className="flex-row items-baseline gap-2">
          <View className="min-w-0 flex-1">
            <Title {...title} />
          </View>
          <Text className="font-sans text-caption tabular-nums text-text-tertiary">{when}</Text>
        </View>
      ) : (
        <Title {...title} />
      )}
      {line ? (
        <Text className={`font-sans text-body-small ${LINE_TONES[tone]}`}>
          <FoundText text={line} typed={isInTitle ? undefined : typed} />
        </Text>
      ) : null}
    </View>
  );
}

export function ListRow({
  title,
  spokenTitle = title,
  lead,
  line,
  when,
  typed,
  tone = "neutral",
  icon,
  iconColor,
  avatar,
  date,
  amount,
  value,
  isSet = false,
  news,
  end,
  onPress,
  disabled = false,
  isInPlace = false,
  isAdd = false,
  picked,
  isFound = false,
  checked,
  ...props
}: ListRowProps) {
  const hasDot = useNewGroups() && picked !== undefined && !isFound;
  // A button inside a button can't be reached by VoiceOver, so with `end` they sit side by side.
  const hasEnd = Boolean(end);
  const wholeRow = hasEnd ? undefined : onPress;
  const wordsOnly = hasEnd ? onPress : undefined;
  // How narrow the words get before the end moves under them; the avatar takes 52 of it.
  const isWide = Boolean(avatar) && hasEnd;
  // Large text needs more room, so the end moves before a name breaks.
  const { fontScale } = useWindowDimensions();
  const isTight = fontScale > 1 && (hasEnd || Boolean(amount || value));
  const room = (isWide ? WORDS_WITH_AVATAR : WORDS) * fontScale;
  // Said in full, else the avatar's name would be read too.
  const spoken = (parts: (string | undefined)[]) => parts.filter(Boolean).join(", ");
  return (
    <Part
      {...props}
      onPress={wholeRow}
      disabled={disabled}
      picked={picked}
      checked={checked}
      aria-label={
        wholeRow
          ? spoken([
              news?.isNew ? news.word : undefined,
              spokenTitle,
              line,
              when,
              date?.title,
              amount,
              value,
            ])
          : undefined
      }
      className="min-h-11 flex-row flex-wrap items-stretch"
    >
      <Part
        onPress={wordsOnly}
        disabled={disabled}
        aria-label={wordsOnly ? spoken([spokenTitle, line, date?.title]) : undefined}
        style={isTight ? { flexBasis: room } : undefined}
        className={`min-h-11 shrink grow flex-row items-center gap-3 px-4 py-[11px] ${isWide ? "basis-52" : "basis-40"}`}
      >
        <Start icon={icon} iconColor={iconColor} avatar={avatar} date={date} />
        <Words
          title={title}
          lead={lead}
          line={line}
          when={when}
          typed={typed}
          tone={tone}
          isName={title === avatar}
        />
      </Part>
      <End
        amount={amount}
        value={value}
        isSet={isSet}
        news={news}
        end={end}
        opens={
          Boolean(wholeRow) &&
          !isInPlace &&
          !isAdd &&
          !news &&
          picked === undefined &&
          checked === undefined
        }
        isAdd={isAdd}
        picked={Boolean(picked)}
        hasDot={hasDot}
        checked={checked}
      />
    </Part>
  );
}
