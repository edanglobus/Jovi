// Phone DayGrid (design/v4/servlex-look/6-jobs.webp, "Calendar"): one day as hours, a column for each tech. The hours
// scroll; `before` and the names stay on top (B954), with large text only the names. More columns than fit go to the side.
import type { StepColor } from "@jovi/shared";
import { type ComponentRef, type ReactNode, useRef, useState } from "react";
import {
  Animated,
  type GestureResponderEvent,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { EDGE, gridSizes } from "../day-grid-sizes";
import { useColors } from "../look";
import { DimmingPressable } from "./PressArea";

export type DayGridJob = {
  id: string;
  /** The customer's first name: a column is narrow. */
  title: string;
  /** "Rekey" */
  line: string;
  /** All a screen reader hears: "11:30 AM, Lucy Hale, Rekey, Arrived, Mike". */
  label: string;
  color: StepColor;
  /** Done or canceled: a light one, so what is still ahead stands out. */
  isOver: boolean;
  /** Minutes from the first hour. */
  start: number;
  minutes: number;
  /** Jobs at one time share the width. */
  lane: number;
  of: number;
  onPress?: () => void;
};

export type DayGridColumn = {
  id: string;
  name: string;
  color?: StepColor;
  /** "Off" */
  under?: string;
  jobs: readonly DayGridJob[];
  /** An empty place was pressed, in minutes from the first hour. Give another way too: a screen reader has no places. */
  onPressAt?: (minute: number) => void;
};

export type DayGridProps = {
  label: string;
  /** "8 AM", one for each hour that shows. */
  hours: readonly string[];
  /** The words at the end of the last hour: "12 AM". */
  end: string;
  /** The hour under the names when it opens, counted from the first one. */
  opensAt: number;
  /** Minutes from the first hour; null on another day. */
  now: number | null;
  columns: readonly DayGridColumn[];
  before?: ReactNode;
  after?: ReactNode;
  bottomInset?: number;
};

const GAP = 3;
/** Above it what is over the hours would leave them no room. */
const LARGE_TEXT = 1.5;

const lanesOf = ({ jobs }: DayGridColumn) => Math.max(1, ...jobs.map(({ of }) => of));

export function DayGrid({
  label,
  hours,
  end,
  opensAt,
  now,
  columns,
  before,
  after,
  bottomInset = 0,
}: DayGridProps) {
  const { bg } = useColors();
  const size = useWindowDimensions();
  const staysOnTop = size.fontScale <= LARGE_TEXT;
  const lanes = columns.reduce((sum, column) => sum + lanesOf(column), 0);
  const { times, lane, hour } = gridSizes(size, lanes);
  const [side] = useState(() => new Animated.Value(0));
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const isPlaced = useRef(false);
  const beforeHeight = useRef(0);
  const nowTop = now === null ? null : (now / 60) * hour;

  // Once the hours are there; then they stay where the person puts them.
  const place = () => {
    if (isPlaced.current) return;
    isPlaced.current = true;
    const y = beforeHeight.current + opensAt * hour;
    if (y > 0) page.current?.scrollTo({ y, animated: false });
  };
  const over = <View className="gap-4 px-4 pb-3">{before}</View>;

  return (
    <View className="flex-1">
      {staysOnTop ? over : null}
      <ScrollView
        ref={page}
        stickyHeaderIndices={[1]}
        contentContainerStyle={{ paddingBottom: bottomInset }}
      >
        <View
          onLayout={({ nativeEvent: { layout } }) => {
            beforeHeight.current = layout.height;
          }}
        >
          {staysOnTop ? null : over}
        </View>
        <View className="flex-row overflow-hidden" style={{ backgroundColor: bg.page }}>
          <Animated.View
            className="flex-row"
            style={{
              marginStart: times,
              transform: [{ translateX: Animated.multiply(side, -1) }],
            }}
          >
            {columns.map((column) => (
              <Name key={column.id} column={column} width={lane * lanesOf(column)} />
            ))}
          </Animated.View>
          {/* The names go under the hours' own column. */}
          <View
            className="absolute inset-y-0 start-0"
            style={{ width: times, backgroundColor: bg.page }}
          />
        </View>
        <View role="group" aria-label={label} className="flex-row" onLayout={place}>
          <Times hours={hours} end={end} hour={hour} width={times} nowTop={nowTop} />
          <Animated.ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: side } } }], {
              useNativeDriver: true,
            })}
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingEnd: EDGE }}
          >
            <View className="flex-row overflow-hidden rounded-card bg-bg-card">
              {columns.map((column) => (
                <Column
                  key={column.id}
                  column={column}
                  width={lane * lanesOf(column)}
                  hours={hours}
                  hour={hour}
                  nowTop={nowTop}
                />
              ))}
            </View>
          </Animated.ScrollView>
        </View>
        {after ? <View className="gap-4 px-4 pt-4">{after}</View> : null}
      </ScrollView>
    </View>
  );
}

function Name({ column: { name, color, under }, width }: { column: DayGridColumn; width: number }) {
  const { step } = useColors();
  return (
    <View className="items-center px-1 pb-2" style={{ width }}>
      <Text
        numberOfLines={1}
        className="font-sans text-label font-[600] text-text-primary"
        style={color ? { color: step[`${color}Text`] } : undefined}
      >
        {name}
      </Text>
      {under ? <Text className="font-sans text-caption text-text-tertiary">{under}</Text> : null}
    </View>
  );
}

/** Each job says its own time. */
function Times({
  hours,
  end,
  hour,
  width,
  nowTop,
}: {
  hours: readonly string[];
  end: string;
  hour: number;
  width: number;
  nowTop: number | null;
}) {
  return (
    <View aria-hidden className="z-10 ps-4" style={{ width }}>
      {hours.map((text) => (
        <Text
          key={text}
          numberOfLines={1}
          className="font-sans text-caption tabular-nums text-text-tertiary"
          style={{ height: hour }}
        >
          {text}
        </Text>
      ))}
      {/* Under the last line: two midnights, so no key of their own words. */}
      <Text numberOfLines={1} className="font-sans text-caption tabular-nums text-text-tertiary">
        {end}
      </Text>
      {nowTop === null ? null : (
        <View
          className="absolute h-2 w-2 rounded-full bg-text-primary"
          style={{ top: nowTop - 3, end: -4 }}
        />
      )}
    </View>
  );
}

function Column({
  column: { jobs, onPressAt },
  width,
  hours,
  hour,
  nowTop,
}: {
  column: DayGridColumn;
  width: number;
  hours: readonly string[];
  hour: number;
  nowTop: number | null;
}) {
  const pressAt = ({ nativeEvent }: GestureResponderEvent) =>
    onPressAt?.((nativeEvent.locationY / hour) * 60);
  return (
    <View style={{ width, height: hours.length * hour }}>
      {hours.map((text, index) =>
        index === 0 ? null : (
          <View
            key={text}
            className="absolute border-t border-border-default"
            style={{ top: index * hour, start: 0, end: GAP }}
          />
        ),
      )}
      {nowTop === null ? null : (
        <View className="absolute inset-x-0 h-0.5 bg-text-primary" style={{ top: nowTop }} />
      )}
      {onPressAt ? (
        <Pressable accessible={false} aria-hidden onPress={pressAt} className="absolute inset-0" />
      ) : null}
      {jobs.map((job) => (
        <Block key={job.id} job={job} hour={hour} />
      ))}
    </View>
  );
}

function Block({ job, hour }: { job: DayGridJob; hour: number }) {
  const { step } = useColors();
  const { color, isOver, lane, of } = job;
  const words = { color: isOver ? step[`${color}Text`] : step.on };
  const inside = (
    <View
      className="flex-1 overflow-hidden rounded-control px-[7px] pt-1"
      // An eighth of its color over the white of the hours.
      style={{ backgroundColor: isOver ? `${step[color]}24` : step[color] }}
    >
      <Text numberOfLines={1} className="font-sans text-label font-[600]" style={words}>
        {job.title}
      </Text>
      <Text numberOfLines={1} className="font-sans text-caption" style={words}>
        {job.line}
      </Text>
    </View>
  );
  return (
    <View
      className="absolute bg-bg-card pb-0.5"
      style={{
        top: (job.start / 60) * hour + 1,
        height: (job.minutes / 60) * hour,
        start: `${(lane / of) * 100}%`,
        width: `${100 / of}%`,
        paddingStart: 1,
        paddingEnd: GAP,
      }}
    >
      {job.onPress ? (
        <DimmingPressable
          role="button"
          aria-label={job.label}
          onPress={job.onPress}
          className="flex-1"
        >
          {inside}
        </DimmingPressable>
      ) : (
        <View accessible aria-label={job.label} className="flex-1">
          {inside}
        </View>
      )}
    </View>
  );
}
