// Phone EmptyRow (design/v4/empty-states), the web's twin: the first row of a GroupCard with nothing
// in it yet. What goes there, and the one next step. `OutlineRows` go under it.

import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { Icon } from "./Icon";

export type EmptyRowProps = {
  title: string;
  body?: string | undefined;
  icon?: IconName;
  /** `done`: good news, nothing waits. A green check, no dashes. */
  tone?: "next" | "done";
  /** The one Button, under the words. */
  children?: ReactNode;
};

export function EmptyRow({ title, body, icon = "plus", tone = "next", children }: EmptyRowProps) {
  const colors = useColors();
  const isDone = tone === "done";
  const { fg, status } = colors;
  return (
    <View className="gap-3 px-4 py-3.5">
      <View className="flex-row items-start gap-3.5">
        <View
          aria-hidden
          className={`size-10 items-center justify-center rounded-full ${isDone ? "bg-status-success-bg" : "border-[1.5px] border-dashed border-text-tertiary"}`}
        >
          <Icon
            name={isDone ? "check" : icon}
            size={18}
            color={isDone ? status.success : fg.icon}
          />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="font-sans text-body font-[600] text-text-primary">{title}</Text>
          {body ? (
            <Text className="font-sans text-body-small text-text-tertiary">{body}</Text>
          ) : null}
        </View>
      </View>
      {children}
    </View>
  );
}
