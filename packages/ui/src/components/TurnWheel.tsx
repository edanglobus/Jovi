// Phone TurnWheel (design/v4/servlex-look/new-job-and-who-goes, 1): lists that turn beside each other, as hour,
// minutes and AM or PM. What stands in the middle is picked. A screen reader turns one with a swipe up or down.
import { type ComponentRef, Fragment, useEffect, useRef } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  Text,
  View,
} from "react-native";
import { DimmingPressable } from "./PressArea";

export type WheelColumn = {
  id: string;
  /** Read aloud: "Hour". */
  label: string;
  /** In their order; no two the same. */
  values: readonly string[];
  picked: string;
  onPick: (value: string) => void;
  /** Stands between it and the next one (":"). */
  join?: string;
};

export type TurnWheelProps = {
  columns: readonly WheelColumn[];
};

const ROW = 36;
const SHOWN = 3;
const HEIGHT = ROW * SHOWN;
/** So the first and the last one can stand in the middle. */
const ENDS = { paddingVertical: ROW } as const;

export function TurnWheel({ columns }: TurnWheelProps) {
  return (
    <View className="overflow-hidden rounded-sheet bg-bg-card px-3 py-1.5">
      <View>
        <View
          aria-hidden
          pointerEvents="none"
          className="absolute inset-x-0 rounded-card bg-bg-selected"
          style={{ top: ROW, height: ROW }}
        />
        <View className="flex-row justify-center gap-2">
          {columns.map((column) => (
            <Fragment key={column.id}>
              <Column {...column} />
              {column.join ? (
                <View aria-hidden className="w-0 items-center justify-center overflow-visible">
                  <Text
                    maxFontSizeMultiplier={1.2}
                    className="w-4 text-center font-sans text-[18px] leading-[24px] font-[600] text-text-primary"
                  >
                    {column.join}
                  </Text>
                </View>
              ) : null}
            </Fragment>
          ))}
        </View>
      </View>
    </View>
  );
}

function Column({ label, values, picked, onPick }: WheelColumn) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const at = Math.max(0, values.indexOf(picked));
  /** Where the finger left it: then the list stands there already. */
  const isAt = useRef(at);
  const start = useRef({ x: 0, y: at * ROW });
  const isDrawn = useRef(false);
  useEffect(() => {
    if (isAt.current !== at) scroll.current?.scrollTo({ y: at * ROW, animated: true });
    isAt.current = at;
  }, [at]);
  const turn = (to: number) => {
    const value = values[Math.max(0, Math.min(values.length - 1, to))];
    if (value !== undefined && value !== picked) onPick(value);
  };
  const rest = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const to = Math.round(nativeEvent.contentOffset.y / ROW);
    isAt.current = to;
    turn(to);
  };
  return (
    <View
      accessible
      role="slider"
      aria-label={label}
      aria-valuetext={picked}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={({ nativeEvent }) =>
        turn(at + (nativeEvent.actionName === "increment" ? 1 : -1))
      }
      className="w-18"
      style={{ height: HEIGHT }}
    >
      <ScrollView
        ref={scroll}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        contentContainerStyle={ENDS}
        contentOffset={start.current}
        // Android knows no `contentOffset`.
        onLayout={() => {
          if (!isDrawn.current) scroll.current?.scrollTo({ y: at * ROW, animated: false });
          isDrawn.current = true;
        }}
        onMomentumScrollEnd={rest}
        onScrollEndDrag={(event) => {
          // Let go without a push: there is no momentum, and the snap comes after this.
          if (Math.abs(event.nativeEvent.velocity?.y ?? 0) < 0.05) rest(event);
        }}
      >
        {values.map((value, index) => (
          <DimmingPressable
            key={value}
            accessible={false}
            onPress={() => turn(index)}
            className="items-center justify-center"
            style={{ height: ROW }}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              className={`font-sans text-[18px] leading-[24px] tabular-nums ${index === at ? "font-[600] text-text-primary" : "text-text-tertiary"}`}
            >
              {value}
            </Text>
          </DimmingPressable>
        ))}
      </ScrollView>
    </View>
  );
}
