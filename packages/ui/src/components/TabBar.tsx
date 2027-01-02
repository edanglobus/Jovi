// Phone TabBar (design/v4/ux-review/phone-owner-today.png): a white bar that floats over the page,
// with a round button beside it.
import { useEffect, useState } from "react";
import { Animated, type LayoutChangeEvent, Pressable, Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { springTo, useSpringValue } from "../motion/spring";
import { usePressScale } from "../motion/use-press-scale";
import { FLOAT_SHADOW } from "../shadows";
import { CountBadge } from "./CountBadge";
import { Icon } from "./Icon";

export type TabBarItem = {
  id: string;
  label: string;
  icon: IconName;
  /** A number on the icon. `words` is what a screen reader says for the tab: "Jobs, 2 need you". */
  count?: { value: number; words: string };
  /** A small dot on the icon, and what a screen reader says for the tab: "More, something waits in Money". */
  sign?: string;
};

export type TabBarProps = {
  items: readonly TabBarItem[];
  /** The open tab's id. */
  active: string;
  /** Runs for the open tab too. */
  onSelect: (id: string) => void;
  /** The round button after the bar; its label is read aloud. */
  action?: { label: string; icon: IconName; onPress: () => void } | null;
  /** Room the phone's own bar takes, from the app's safe area. */
  bottomInset: number;
};

/** The classes `h-16` below. */
const HEIGHT = 64;
const MIN_UNDER = 12;
const spaceUnder = (bottomInset: number) => Math.max(bottomInset, MIN_UNDER);

/** From the screen's end to the bar's top: the room a page keeps free under its content. */
export const tabBarRoom = (bottomInset: number): number => spaceUnder(bottomInset) + HEIGHT;

/** The bar's height is fixed, so its words can grow only a little. */
const MAX_TEXT_GROWTH = 1.2;

export function TabBar({ items, active, onSelect, action, bottomInset }: TabBarProps) {
  return (
    <View
      className="absolute inset-x-2 flex-row gap-3"
      style={{ bottom: spaceUnder(bottomInset) }}
      // Touches between the bar and the button go to the page.
      pointerEvents="box-none"
    >
      <Tabs items={items} active={active} onSelect={onSelect} />
      {action ? <Action {...action} /> : null}
    </View>
  );
}

function Tabs({ items, active, onSelect }: Pick<TabBarProps, "items" | "active" | "onSelect">) {
  const [first, setFirst] = useState({ x: 0, width: 0 });
  const measure = ({ nativeEvent }: LayoutChangeEvent) => setFirst(nativeEvent.layout);
  return (
    <View
      role="tablist"
      className="h-16 min-w-0 flex-1 flex-row items-center rounded-full border border-border-default bg-bg-surface px-1.5"
      style={FLOAT_SHADOW}
    >
      <Pill index={items.findIndex((item) => item.id === active)} first={first} />
      {items.map((item, index) => (
        <Tab
          key={item.id}
          item={item}
          isActive={item.id === active}
          onPress={() => onSelect(item.id)}
          onLayout={index === 0 ? measure : undefined}
        />
      ))}
    </View>
  );
}

/** Behind the open tab. `first` is the first tab's place: all tabs are as wide. */
function Pill({ index, first }: { index: number; first: { x: number; width: number } }) {
  const at = useSpringValue(index);
  useEffect(() => springTo(at, index), [at, index]);
  // Right to left, the first tab stands last from the left and the pill moves the other way.
  const step = first.x > first.width ? -first.width : first.width;
  const translateX = at.interpolate({ inputRange: [0, 1], outputRange: [0, step] });
  return (
    <View aria-hidden className="absolute start-1.5" style={{ width: first.width }}>
      <Animated.View style={{ transform: [{ translateX }] }}>
        <View className="h-13 rounded-full bg-bg-brand-selected" />
      </Animated.View>
    </View>
  );
}

type TabProps = {
  item: TabBarItem;
  isActive: boolean;
  onPress: () => void;
  onLayout: ((event: LayoutChangeEvent) => void) | undefined;
};

function Tab({ item, isActive, onPress, onLayout }: TabProps) {
  const colors = useColors();
  const press = usePressScale();
  return (
    <Pressable
      role="tab"
      aria-selected={isActive}
      {...((item.count || item.sign) && { "aria-label": item.count?.words ?? item.sign })}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onLayout={onLayout}
      className="min-w-11 flex-1"
    >
      <Animated.View style={press.style}>
        <View className="h-13 items-center justify-center gap-px">
          <View aria-hidden>
            <Icon
              name={item.icon}
              size={22}
              color={isActive ? colors.text.link : colors.text.secondary}
            />
            {item.count ? (
              <View className="absolute -top-1.5 start-3.5">
                <CountBadge count={item.count.value} />
              </View>
            ) : item.sign ? (
              <View className="absolute -top-0.5 -end-1.5 size-2.5 rounded-full border-2 border-bg-surface bg-status-danger" />
            ) : null}
          </View>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={MAX_TEXT_GROWTH}
            className={`font-sans text-caption font-[600] ${isActive ? "text-text-link" : "text-text-secondary"}`}
          >
            {item.label}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

function Action({ label, icon, onPress }: NonNullable<TabBarProps["action"]>) {
  const colors = useColors();
  const press = usePressScale();
  return (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      {({ pressed }) => (
        <Animated.View style={press.style}>
          <View
            aria-hidden
            className={`h-16 w-16 items-center justify-center rounded-full ${pressed ? "bg-action-primary-hover" : "bg-action-primary"}`}
            style={FLOAT_SHADOW}
          >
            <Icon name={icon} size={24} color={colors.text.onAction} />
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}
