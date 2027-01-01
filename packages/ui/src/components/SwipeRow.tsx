// Phone SwipeRow (design/v4/servlex-look, 24-swiping): a row that moves aside. To the left it shows up to two buttons,
// to the right the one next step, and all the way to the right does that step. JobRow gives a screen reader the
// same ones as actions of the row, so no one needs the swipe. One row is open at a time.

import type { StepColor } from "@jovi/shared";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, I18nManager, PanResponder, Text, View } from "react-native";
import { haptic } from "../haptic";
import type { IconName } from "../icons/names";
import { useColors } from "../look";
import { isMotionReduced } from "../motion/reduced-motion";
import { springTo, useSpringValue } from "../motion/spring";
import { Icon } from "./Icon";
import { DimmingPressable } from "./PressArea";

export type SwipeAction = {
  id: string;
  label: string;
  icon: IconName;
  onPress: () => void;
};

/** The next step, in its color. */
export type SwipeForward = SwipeAction & { color: StepColor };

type SwipeRowProps = {
  /** None: the row doesn't go to the left. */
  actions: readonly SwipeAction[];
  /** Left out: it doesn't go to the right. */
  forward?: SwipeForward | undefined;
  /** Opens and closes once by itself, to show that it can. Not with reduced motion or a screen reader. */
  isPeeking?: boolean | undefined;
  /** The person moved it themselves. */
  onSwiped?: (() => void) | undefined;
  children: ReactNode;
};

const WIDTH = 88;
/** Under this the finger may only be scrolling the page. */
const START = 12;
/** So much of the row, and the step is done when the finger lets go. */
const ALL_THE_WAY = 0.55;
const PEEK_MS = { wait: 900, move: 350, stay: 900 };

/** Where the row rests after the finger lets go: open or closed. `moved` counts toward open. */
export function restsOpen(moved: number, speed: number, width: number): boolean {
  if (Math.abs(speed) > 0.4) return speed > 0;
  return moved > width / 2;
}

type Rest = "closed" | "actions" | "forward";

/** `moved` and `speed` count to the left, where the actions show; below zero is to the right. */
export function restAfter(
  { moved, speed }: { moved: number; speed: number },
  { actions, row }: { actions: number; row: number },
): Rest | "run" {
  if (moved === 0) return "closed";
  if (moved > 0) return restsOpen(moved, speed, actions) ? "actions" : "closed";
  if (-moved > row * ALL_THE_WAY && speed <= 0.4) return "run";
  return restsOpen(-moved, -speed, WIDTH) ? "forward" : "closed";
}

const between = (low: number, value: number, high: number) => Math.min(Math.max(value, low), high);

/** From one side a finger only closes it: it never goes over to the other side in one move. */
function placeOf(rest: Rest, dx: number, room: { actions: number; forward: number }): number {
  if (rest === "actions") return between(0, room.actions + dx, room.actions);
  if (rest === "forward") return between(-room.forward, dx - WIDTH, 0);
  return between(-room.forward, dx, room.actions);
}

let openRow: (() => void) | null = null;

/** For a list that starts to scroll. */
export const closeSwipedRow = () => openRow?.();

export function SwipeRow({ actions, forward, isPeeking, onSwiped, children }: SwipeRowProps) {
  const { step } = useColors();
  const [rest, setRest] = useState<Rest>("closed");
  const [row, setRow] = useState(0);
  const at = useSpringValue(0);
  const width = actions.length * WIDTH;
  // Right to left, the buttons stand on the left and the row moves the other way.
  const side = I18nManager.isRTL ? 1 : -1;
  const room = { actions: width, forward: forward ? row : 0 };
  const now = { rest, room, row, side };
  /** The same function for as long as the row stands, so the open one is known by it. */
  const close = useRef(() => settleNow.current("closed")).current;
  const seen = useRef(now);
  seen.current = now;

  const settle = (to: Rest) => {
    if (to !== "closed" && openRow !== close) {
      openRow?.();
      openRow = close;
    }
    if (to === "closed" && openRow === close) openRow = null;
    setRest(to);
    springTo(at, side * (to === "actions" ? width : to === "forward" ? -WIDTH : 0));
  };
  const letGo = (dx: number, vx: number) => {
    const moved = placeOf(rest, dx, room);
    onSwiped?.();
    const to = restAfter({ moved, speed: vx }, { actions: width, row });
    if (to !== "run") return settle(to);
    settle("closed");
    haptic("tick");
    forward?.onPress();
  };
  const letGoNow = useRef(letGo);
  letGoNow.current = letGo;
  const settleNow = useRef(settle);
  settleNow.current = settle;
  // Gone while open: nothing is left to close.
  useEffect(
    () => () => {
      if (openRow === close) openRow = null;
    },
    [close],
  );

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        seen.current.room.actions + seen.current.room.forward > 0 &&
        Math.abs(dx) > START &&
        Math.abs(dx) > Math.abs(dy) * 1.5,
      onPanResponderMove: (_, { dx }) => {
        const { rest: from, room: free, side: way } = seen.current;
        at.setValue(way * placeOf(from, dx * way, free));
      },
      onPanResponderRelease: (_, { dx, vx }) =>
        letGoNow.current(dx * seen.current.side, vx * seen.current.side),
      onPanResponderTerminate: () => settleNow.current(seen.current.rest),
    }),
  ).current;

  const canPeek = isPeeking === true && width > 0;
  useEffect(() => {
    if (!canPeek) return;
    const move = (toValue: number) =>
      Animated.timing(at, { toValue, duration: PEEK_MS.move, useNativeDriver: true });
    const peek = Animated.sequence([move(side * WIDTH), Animated.delay(PEEK_MS.stay), move(0)]);
    // Asked when it starts: the phone's answer about motion may come after the first draw.
    let isLeft = false;
    let hasStarted = false;
    const start = (isRead: boolean) => {
      if (isRead || isLeft || isMotionReduced()) return;
      hasStarted = true;
      peek.start();
    };
    const timer = setTimeout(() => {
      AccessibilityInfo.isScreenReaderEnabled().then(start, () => undefined);
    }, PEEK_MS.wait);
    return () => {
      isLeft = true;
      clearTimeout(timer);
      if (!hasStarted) return;
      peek.stop();
      // Stopped half way (Got it, or another row was swiped): it must not stay open.
      settleNow.current(seen.current.rest);
    };
  }, [at, canPeek, side]);

  if (actions.length === 0 && !forward) return children;
  return (
    <View
      className="overflow-hidden"
      onLayout={({ nativeEvent }) => setRow(nativeEvent.layout.width)}
      {...pan.panHandlers}
    >
      {forward ? (
        <Behind isOpen={rest === "forward"} opacity={shownWhen(at, -side)} place="start">
          <View className="grow" style={{ backgroundColor: step[forward.color] }}>
            <Back
              action={forward}
              color={step[forward.color]}
              isOpen={rest === "forward"}
              onClose={() => settle("closed")}
            />
          </View>
        </Behind>
      ) : null}
      <Behind isOpen={rest === "actions"} opacity={shownWhen(at, side)} place="end">
        {actions.map((action) => (
          <Back
            key={action.id}
            action={action}
            // Blue calls, gray changes.
            color={action.icon === "phone" ? step.accepted : step.waiting}
            isOpen={rest === "actions"}
            onClose={() => settle("closed")}
          />
        ))}
      </Behind>
      <Animated.View style={{ transform: [{ translateX: at }] }}>
        <View className="bg-bg-card">{children}</View>
      </Animated.View>
    </View>
  );
}

/** At rest nothing is drawn behind the row: its color would show at the group's round corners. */
const shownWhen = (at: Animated.Value, way: number) =>
  at.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [way < 0 ? 1 : 0, 0, way > 0 ? 1 : 0],
    extrapolate: "clamp",
  });

function Behind({
  isOpen,
  opacity,
  place,
  children,
}: {
  isOpen: boolean;
  opacity: ReturnType<typeof shownWhen>;
  /** The step fills the row behind it; the buttons stand at its end. */
  place: "start" | "end";
  children: ReactNode;
}) {
  return (
    <Animated.View
      // Closed, they are behind the row: not to be reached by a screen reader or a key.
      aria-hidden={!isOpen}
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        end: 0,
        ...(place === "start" && { start: 0 }),
        flexDirection: "row",
        opacity,
        pointerEvents: isOpen ? "auto" : "none",
      }}
    >
      {children}
    </Animated.View>
  );
}

function Back({
  action,
  color,
  isOpen,
  onClose,
}: {
  action: SwipeAction;
  color: string | undefined;
  isOpen: boolean;
  onClose: () => void;
}) {
  const { step } = useColors();
  return (
    <DimmingPressable
      role="button"
      disabled={!isOpen}
      onPress={() => {
        onClose();
        action.onPress();
      }}
      className="grow items-center justify-center gap-1 px-1"
      style={{ width: WIDTH, maxWidth: WIDTH, backgroundColor: color }}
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
  );
}
