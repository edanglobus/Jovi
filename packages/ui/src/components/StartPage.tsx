// Phone StartPage (design/v4/servlex-look/10-log-in-and-customer-pages.webp, the blue page): while the app opens.
// Its first frame is the phone's own start screen (app.json), so nothing jumps; then the logo's line draws itself to
// its dot. Spec: agent-os/specs/2027-01-02-0900-opening-the-app (B1051).
import { type ReactNode, useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { LOGO_LINE, START_LOGO } from "../icons/logo-line";
import { useColors } from "../look";
import { isMotionReduced, motionKnown, watchReducedMotion } from "../motion/reduced-motion";
import { DayBlue } from "./DayBlue";

const DRAW_MS = 800;
const LEAVE_MS = 200;
const DOT_MS = 700;

const { path, length, width, dot, viewBox } = LOGO_LINE;
/**
 * The line is this many short ones that light up one after the other. The phone can do that alone while the app under
 * it is busy starting; the length of one line it can't, so it would stand still and then jump.
 */
const PIECES = 20;
const PIECE = length / PIECES;
/** What moves when, in parts of DRAW_MS. */
const LINE_FROM = 0.05;
const LINE_TO = 0.75;
const DOT_TO = 0.88;
/** How big the dot gets while it beats: still inside the picture. */
const BEAT = 1.15;

const LINE = { d: path, fill: "none", strokeWidth: width, strokeLinecap: "round" } as const;
const SVG = { width: START_LOGO, height: START_LOGO, viewBox } as const;

export type StartPageProps = {
  /** Read aloud for the logo: the app's name. */
  name: string;
  /** One short line, when the logo is done: nobody reads it on a quick start. */
  line: string;
  /** The app under it can be seen: it fades out, and lets every press through at once. */
  isLeaving?: boolean;
};

/** An app opens once: a page that is made again while it opens goes on where the one before it was. */
let began: number | null = null;
const shareNow = () => (began === null ? 0 : Math.min((Date.now() - began) / DRAW_MS, 1));

/** From 0, the phone's own start screen, to 1, the whole logo. Still for who turned motion off. */
function useDrawing() {
  const [drawn] = useState(() => new Animated.Value(shareNow()));
  const [beat] = useState(() => new Animated.Value(0));
  useEffect(() => {
    watchReducedMotion();
    let isGone = false;
    void motionKnown().then(() => {
      if (isGone) return;
      if (isMotionReduced()) {
        // Long ago: a page that is made again has it all from its first frame.
        began = 0;
        return drawn.setValue(1);
      }
      const share = shareNow();
      began ??= Date.now();
      const step = (toValue: number, duration: number, easing = Easing.linear) => ({
        toValue,
        duration,
        easing,
        useNativeDriver: true,
      });
      Animated.sequence([
        Animated.timing(drawn, step(1, (1 - share) * DRAW_MS)),
        // Still waiting: the dot is alive, so the app is too.
        Animated.loop(
          Animated.sequence([
            Animated.timing(beat, step(1, DOT_MS, Easing.inOut(Easing.quad))),
            Animated.timing(beat, step(0, DOT_MS, Easing.inOut(Easing.quad))),
          ]),
        ),
      ]).start();
    });
    return () => {
      isGone = true;
      drawn.stopAnimation();
      beat.stopAnimation();
    };
  }, [drawn, beat]);
  return { drawn, beat };
}

/** Fills its parent, over what stands there. */
export function StartPage({ name, line, isLeaving = false }: StartPageProps) {
  const { drawn, beat } = useDrawing();
  const [leaving] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!isLeaving) return;
    if (isMotionReduced()) return leaving.setValue(1);
    Animated.timing(leaving, { toValue: 1, duration: LEAVE_MS, useNativeDriver: true }).start();
  }, [isLeaving, leaving]);
  const from = (start: number, end: number) =>
    drawn.interpolate({ inputRange: [start, end], outputRange: [0, 1], extrapolate: "clamp" });
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { opacity: leaving.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
      ]}
      pointerEvents={isLeaving ? "none" : "auto"}
      accessibilityViewIsModal={!isLeaving}
      aria-hidden={isLeaving}
    >
      <View className="flex-1 items-center justify-center overflow-hidden bg-day-middle">
        <Layer opacity={from(0, 0.4)}>
          <DayBlue />
        </Layer>
        {/* Goes toward the person as Today comes. */}
        <Animated.View
          style={{
            transform: [
              { scale: leaving.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
            ],
          }}
        >
          <LogoDrawing name={name} from={from} beat={beat} />
          <View className="absolute -inset-x-20 top-full items-center pt-8">
            <Animated.View style={{ opacity: from(DOT_TO, 1) }}>
              <Text className="text-center font-sans text-display font-[700] text-day-text">
                {line}
              </Text>
            </Animated.View>
          </View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

type Share = Animated.AnimatedInterpolation<number>;

function LogoDrawing({
  name,
  from,
  beat,
}: {
  name: string;
  from: (start: number, end: number) => Share;
  beat: Animated.Value;
}) {
  const { day } = useColors();
  const window = (LINE_TO - LINE_FROM) / PIECES;
  return (
    <View accessible role="img" aria-label={name} style={{ width: START_LOGO, height: START_LOGO }}>
      <Svg {...SVG}>
        <Path {...LINE} stroke={day.track} />
        <Circle {...dot} fill={day.track} />
      </Svg>
      {Array.from({ length: PIECES }, (_, piece) => {
        const start = LINE_FROM + piece * window;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces never change
          <Layer key={piece} opacity={from(start, start + window)}>
            <Svg {...SVG}>
              <Path
                {...LINE}
                stroke={day.text}
                strokeDasharray={[PIECE, length * 2]}
                strokeDashoffset={-piece * PIECE}
              />
            </Svg>
          </Layer>
        );
      })}
      <Layer opacity={from(LINE_TO, DOT_TO)}>
        <Svg {...SVG}>
          <Circle {...dot} fill={day.text} />
        </Svg>
      </Layer>
      <Layer opacity={beat}>
        <Svg {...SVG}>
          <Circle {...dot} r={dot.r * BEAT} fill={day.text} />
        </Svg>
      </Layer>
    </View>
  );
}

const Layer = ({ opacity, children }: { opacity: Share | Animated.Value; children: ReactNode }) => (
  <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>{children}</Animated.View>
);
