// Phone MoreRow (design/v4/ux-review/phone-new-job.png): the rest of a form under one link, the
// web's `DrawerMore`. The caller holds `open`, so it can open the part for a problem in it.
import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { useColors } from "../look";
import { Icon } from "./Icon";
import { TextLink } from "./TextLink";

export type MoreRowProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The link that opens it. */
  label: string;
  title: string;
  hideLabel: string;
  children: ReactNode;
};

export function MoreRow({ open, onOpenChange, label, title, hideLabel, children }: MoreRowProps) {
  const isNew = useNewGroups();
  if (!open) return <OpenLink label={label} onPress={() => onOpenChange(true)} />;
  return (
    <View className={isNew ? "gap-3" : "gap-5 border-t border-border-default pt-5"}>
      <View
        className={`flex-row flex-wrap items-center justify-between gap-x-4 gap-y-3 ${isNew ? "px-1" : ""}`}
      >
        <Text
          role="heading"
          className={`shrink font-sans text-text-primary ${isNew ? "text-title leading-[24px]" : "text-body font-[600]"}`}
        >
          {title}
        </Text>
        <TextLink aria-expanded onPress={() => onOpenChange(false)}>
          {hideLabel}
        </TextLink>
      </View>
      {children}
    </View>
  );
}

function OpenLink({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useColors();
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      role="button"
      aria-expanded={false}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`min-h-11 flex-row items-center gap-2 self-start rounded-full px-3.5 ${pressed ? "bg-bg-brand-subtle" : "bg-transparent"}`}
    >
      <View aria-hidden>
        <Icon name="plus" color={colors.fg.icon} />
      </View>
      <Text className="shrink font-sans text-label font-[600] text-text-link">{label}</Text>
    </Pressable>
  );
}
