// Phone SwipeRow (design/v4/servlex-look, the owner's Today): a row that moves aside and shows up to three
// buttons. JobRow gives a screen reader the same ones as actions of the row, so no one needs the swipe.
import { type ReactNode, useRef, useState } from "react";
import { Animated, I18nManager, PanResponder, Text, View } from "react-native";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { springTo, useSpringValue } from "../motion/spring";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type SwipeAction = {
  id: string;
  label: string;
  icon: IconName;
  onPress: () => void;
};

type SwipeRowProps = {
  /** None: the row stays where it is. */
  actions: readonly SwipeAction[];
  children: ReactNode;
};

const WIDTH = 76;
/** Under this the finger may only be scrolling the page. */
const START = 12;

/** Where the row rests after the finger lets go: open or closed. `moved` counts toward open. */
export function restsOpen(moved: number, speed: number, width: number): boolean {
  if (Math.abs(speed) > 0.4) return speed > 0;
  return moved > width / 2;
}

export function SwipeRow({ actions, children }: SwipeRowProps) {
  const { step, day } = useColors();
  const backs = [step.accepted, day.to, step.waiting];
  const [isOpen, setIsOpen] = useState(false);
  const at = useSpringValue(0);
  const width = actions.length * WIDTH;
  // Right to left, the buttons stand on the left and the row moves the other way.
  const side = I18nManager.isRTL ? 1 : -1;
  const now = { isOpen, width, side };
  const seen = useRef(now);
  seen.current = now;

  const settle = (open: boolean) => {
    setIsOpen(open);
    springTo(at, open ? side * width : 0);
  };
  const settleNow = useRef(settle);
  settleNow.current = settle;

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        seen.current.width > 0 && Math.abs(dx) > START && Math.abs(dx) > Math.abs(dy) * 1.5,
      onPanResponderMove: (_, { dx }) => {
        const { isOpen: wasOpen, width: room, side: way } = seen.current;
        const moved = dx * way + (wasOpen ? room : 0);
        at.setValue(way * Math.min(Math.max(moved, 0), room));
      },
      onPanResponderRelease: (_, { dx, vx }) => {
        const { isOpen: wasOpen, width: room, side: way } = seen.current;
        settleNow.current(restsOpen(dx * way + (wasOpen ? room : 0), vx * way, room));
      },
      onPanResponderTerminate: () => settleNow.current(seen.current.isOpen),
    }),
  ).current;

  // At rest nothing is drawn behind the row: its blue would show at the group's round corners.
  const shown = at.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [1, 0, 1],
    extrapolate: "clamp",
  });

  if (actions.length === 0) return children;
  return (
    <View className="overflow-hidden" {...pan.panHandlers}>
      <Animated.View
        // Closed, they are behind the row: not to be reached by a screen reader or a key.
        aria-hidden={!isOpen}
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          end: 0,
          flexDirection: "row",
          opacity: shown,
          pointerEvents: isOpen ? "auto" : "none",
        }}
      >
        {actions.map((action, index) => (
          <DimmingPressable
            key={action.id}
            role="button"
            disabled={!isOpen}
            onPress={() => {
              settle(false);
              action.onPress();
            }}
            className="items-center justify-center gap-1 px-1"
            style={{ width: WIDTH, backgroundColor: backs[index % backs.length] }}
          >
            <Icon name={action.icon} size={20} color={step.on} />
            <Text
              numberOfLines={2}
              maxFontSizeMultiplier={1.2}
              className="text-center font-sans text-caption"
              style={{ color: step.on }}
            >
              {action.label}
            </Text>
          </DimmingPressable>
        ))}
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: at }] }}>
        <View className="bg-bg-card">{children}</View>
      </Animated.View>
    </View>
  );
}
