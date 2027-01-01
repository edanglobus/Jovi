// Phone OfferRail (design/v4/servlex-look/5-offers.webp): the jobs a tech can take, side by side. The next one
// looks in from the edge, so nobody misses it. One offer is as wide as the page.
import {
  type ComponentProps,
  type ComponentRef,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Easing,
  I18nManager,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useColors } from "../look";
import { isMotionReduced, watchReducedMotion } from "../motion/reduced-motion";
import { useAnnounce } from "../use-announce";
import { useRoomy } from "../use-roomy";
import { Button } from "./Button";
import { GroupTitle } from "./GroupTitle";
import { DimmingPressable } from "./PressArea";

type Press = { label: string; spoken: string; onPress: () => void };

export type RailCard = {
  id: string;
  title: string;
  line?: string | undefined;
  /** Goes on from `line`, in green: "fits your day". */
  good?: string | null | undefined;
  /** What they keep, in green, over what it is of: "$52.50", "of $150". */
  amount?: { value: string; under: string } | null | undefined;
  note?: { text: string; isWarning: boolean } | null | undefined;
  /** An answer that did not get through. */
  problem?: string | null | undefined;
  /** Opens the offer. */
  onPress?: (() => void) | undefined;
  no: Press;
  /** `working`: what the button says while its answer is on the way; null when none is. */
  yes: Press & { working: string | null };
  /** Someone else has the job. It goes by itself after `goesIn` milliseconds, or with `ok`. */
  taken?:
    | {
        word: string;
        line: string;
        goesIn?: number | undefined;
        isHeld?: boolean;
        ok?: Press | undefined;
      }
    | null
    | undefined;
  /** A finger is on the card, or gone from it. */
  onHold?: ((isOn: boolean) => void) | undefined;
};

export type OfferRailProps = {
  title: string;
  /** "1 of 3", for the one in front. */
  place: (number: number, count: number) => string;
  cards: readonly RailCard[];
};

/** The page's own padding, which the rail runs over on both sides. */
const EDGE = 16;
const GAP = 10;
/** How much less than the page a card takes, so the next one is seen. */
const PEEK = 64;

/** The offer in front, from 0. The last one never reaches the start of the page, so half a card is enough. */
export function offerAt(x: number, width: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.round(x / (width + GAP))));
}

export function OfferRail({ title, place, cards }: OfferRailProps) {
  const { width: page } = useWindowDimensions();
  const [x, setX] = useState(0);
  const count = cards.length;
  const width = page - EDGE * 2 - (count > 1 ? PEEK : 0);
  const front = offerAt(x, width, count);
  // A sooner offer comes in before the one they look at: that one stays under the thumb.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const seen = useRef<string | undefined>(undefined);
  const ids = cards.map(({ id }) => id).join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the offers change, never while a finger moves them.
  useLayoutEffect(() => {
    const at = cards.findIndex(({ id }) => id === seen.current);
    if (at < 0 || at === front) seen.current = cards[front]?.id;
    else scroll.current?.scrollTo({ x: at * (width + GAP), animated: false });
  }, [ids]);
  const onScroll = (to: number) => {
    setX(to);
    seen.current = cards[offerAt(to, width, count)]?.id;
  };
  if (count === 0) return null;
  return (
    <View className="gap-2">
      <GroupTitle
        title={title}
        color="waiting"
        end={count > 1 ? place(front + 1, count) : undefined}
      />
      <ScrollView
        ref={scroll}
        horizontal
        scrollEnabled={count > 1}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={width + GAP}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => onScroll(nativeEvent.contentOffset.x)}
        style={{ marginHorizontal: -EDGE }}
        contentContainerStyle={{ gap: GAP, paddingHorizontal: EDGE }}
      >
        {cards.map((card) => (
          <Offer key={card.id} card={card} width={width} />
        ))}
      </ScrollView>
      {count > 1 ? <Dots count={count} front={front} /> : null}
    </View>
  );
}

/** Only to look at: a screen reader hears "1 of 3" and goes through the cards. */
function Dots({ count, front }: { count: number; front: number }) {
  return (
    <View aria-hidden className="h-4 flex-row items-center justify-center gap-4">
      {Array.from({ length: count }, (_, index) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: a dot is its place.
          key={index}
          className={`size-[7px] rounded-full ${index === front ? "bg-action-primary opacity-100" : "bg-text-tertiary opacity-40"}`}
        />
      ))}
    </View>
  );
}

function Offer({ card, width }: { card: RailCard; width: number }) {
  const { onHold, taken, problem } = card;
  const { text } = useColors();
  useAnnounce(taken ? `${card.title}. ${taken.word}. ${taken.line}` : undefined);
  const hold = onHold && {
    onTouchStart: () => onHold(true),
    onTouchEnd: () => onHold(false),
    onTouchCancel: () => onHold(false),
  };
  return (
    <View
      {...hold}
      className={`rounded-sheet px-3.5 pb-2.5 pt-3 ${taken ? "bg-bg-selected" : "bg-bg-card"}`}
      style={{ width }}
    >
      <Words card={card} />
      {taken ? (
        <View accessible aria-live="polite">
          <Text className="pt-1 font-sans text-body-small" style={{ color: text.tertiary }}>
            {taken.line}
          </Text>
        </View>
      ) : (
        <Note note={card.note} />
      )}
      {problem && !taken ? (
        <Text role="alert" className="pt-1 font-sans text-body-small text-status-danger">
          {problem}
        </Text>
      ) : null}
      <View className="grow" />
      {taken ? <Taken taken={taken} /> : <Answers no={card.no} yes={card.yes} />}
    </View>
  );
}

function Note({ note }: Pick<RailCard, "note">) {
  if (!note) return null;
  return (
    <Text
      className={`pt-1 font-sans text-body-small ${note.isWarning ? "font-[500] text-step-needs-tech-text" : "text-text-tertiary"}`}
    >
      {note.text}
    </Text>
  );
}

/** When and what, and what they keep of it. A press opens the offer. */
function Words({ card: { title, line, good, amount, taken, onPress } }: { card: RailCard }) {
  const { fontScale } = useWindowDimensions();
  const lines = fontScale > 1 ? undefined : 1;
  const end = taken ? { value: taken.word, under: null } : amount;
  const tone = taken ? "text-text-tertiary" : "text-text-primary";
  const words = (
    <View className="flex-row flex-wrap gap-x-3">
      <View className="min-w-0 shrink grow" style={{ flexBasis: 150 * fontScale }}>
        <Text numberOfLines={lines} className={`font-sans text-body font-[600] ${tone}`}>
          {title}
        </Text>
        {line ? (
          <Text numberOfLines={lines} className="font-sans text-body-small text-text-tertiary">
            {line}
            {good && !taken ? (
              <Text className="font-[500] text-step-done-text">{`, ${good}`}</Text>
            ) : null}
          </Text>
        ) : null}
      </View>
      {end ? (
        <View className="ms-auto shrink-0 items-end">
          <Text
            className={`font-sans text-body font-[600] tabular-nums ${taken ? "text-text-tertiary" : "text-step-done-text"}`}
          >
            {end.value}
          </Text>
          {end.under ? (
            <Text className="font-sans text-body-small text-text-tertiary">{end.under}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
  if (!onPress || taken) return <View accessible>{words}</View>;
  return (
    <DimmingPressable
      role="button"
      aria-label={[title, line, good, amount?.value, amount?.under].filter(Boolean).join(", ")}
      onPress={onPress}
      className="min-h-11"
    >
      {words}
    </DimmingPressable>
  );
}

function Quiet({ label, spoken, onPress, isOff = false }: Press & { isOff?: boolean }) {
  return (
    <DimmingPressable
      role="button"
      aria-label={spoken}
      disabled={isOff}
      onPress={onPress}
      className="min-h-11 min-w-[104px] grow justify-center"
    >
      <View
        className={`min-h-10 items-center justify-center rounded-full bg-bg-selected px-4 py-2 ${isOff ? "opacity-50" : "opacity-100"}`}
      >
        <Text className="font-sans text-label font-[600] text-text-primary">{label}</Text>
      </View>
    </DimmingPressable>
  );
}

function Answers({ no, yes }: Pick<RailCard, "no" | "yes">) {
  const roomy = useRoomy();
  const isWorking = yes.working !== null;
  const take: ComponentProps<typeof Button> = {
    size: "md",
    "aria-label": yes.spoken,
    loading: isWorking,
    onPress: yes.onPress,
    children: yes.label,
    ...(yes.working !== null && { loadingLabel: yes.working }),
  };
  return (
    <View className={`gap-2 pt-2 ${roomy ? "flex-row" : "flex-col-reverse"}`}>
      <Quiet {...no} isOff={isWorking} />
      <View className={roomy ? "grow-[3] justify-center" : ""}>
        <Button {...take} />
      </View>
    </View>
  );
}

type TakenWords = NonNullable<RailCard["taken"]>;

function Taken({ taken: { goesIn, isHeld = false, ok } }: { taken: TakenWords }) {
  if (ok) {
    return (
      <View className="flex-row pt-2">
        <Quiet {...ok} />
      </View>
    );
  }
  return goesIn === undefined ? null : <TimeLeft all={goesIn} isHeld={isHeld} />;
}

/** The line that gets shorter until the card goes. It stands still under a finger, and with reduced motion. */
function TimeLeft({ all, isHeld }: { all: number; isHeld: boolean }) {
  const { border, text } = useColors();
  const [part] = useState(() => new Animated.Value(1));
  useEffect(watchReducedMotion, []);
  useEffect(() => {
    if (isHeld || isMotionReduced()) return;
    // From where it stood when the finger came.
    let run: Animated.CompositeAnimation | undefined;
    part.stopAnimation((left) => {
      run = Animated.timing(part, {
        toValue: 0,
        duration: all * left,
        easing: Easing.linear,
        useNativeDriver: true,
      });
      run.start();
    });
    return () => run?.stop();
  }, [all, isHeld, part]);
  const bar = { height: 4, borderRadius: 2 };
  return (
    <View aria-hidden className="pb-2 pt-6">
      <View style={[bar, { backgroundColor: border.default, overflow: "hidden" }]}>
        <Animated.View
          style={[
            bar,
            {
              backgroundColor: text.tertiary,
              transformOrigin: I18nManager.isRTL ? "100% 50%" : "0% 50%",
              transform: [{ scaleX: part }],
            },
          ]}
        />
      </View>
    </View>
  );
}
