// A drawing that stands at the end of the box it is in, as wide as the box
// (spec 2026-12-28-1000-full-page-backgrounds). Every size is a share of that box, so the small pages of
// Appearance show the same one. Decoration only: whoever shows it hides it from readers.
import { TopFade } from "@jovi/ui";
import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { Mascot } from "./Mascot";

export interface PagePictureProps {
  /** From the page's top to where the drawing stands. */
  sky: readonly [top: string, bottom: string];
  /** Under the drawing, to the page's end. */
  ground: string;
  /** The px of the ground, as behind a tab bar. */
  foot: number;
  /** Fills the drawing's place. */
  drawing: ReactNode;
  /** In px of the drawing at its own size, as all below. */
  width: number;
  height: number;
  /** The drawing's start that is out of the page. */
  lead: number;
  /** The part of its width the page shows, after `lead`. */
  shows: number;
  /** `start`: after `lead`. `ground`: the part of him that is over the ground. */
  mascot: {
    pose: Exclude<Parameters<typeof Mascot>[0]["pose"], undefined>;
    start: number;
    size: number;
    ground: number;
  } | null;
}

export function PagePicture({
  sky: [top, bottom],
  ground,
  foot,
  drawing,
  width,
  height,
  lead,
  shows,
  mascot,
}: PagePictureProps) {
  const of = (px: number, all: number) => `${(px / all) * 100}%` as const;
  return (
    <View style={{ ...FILL, overflow: "hidden", backgroundColor: ground }}>
      {/* What of the mascot is under the ground is cut here. */}
      <View style={{ ...FILL, bottom: foot, overflow: "hidden" }}>
        <TopFade from={top} to={bottom} height="100%" />
        <View
          style={{ position: "absolute", bottom: 0, start: 0, end: 0, aspectRatio: shows / height }}
        >
          <View
            style={{
              position: "absolute",
              bottom: 0,
              height: "100%",
              start: of(-lead, shows),
              width: of(width, shows),
            }}
          >
            {drawing}
          </View>
          {mascot ? (
            <View
              style={{
                position: "absolute",
                aspectRatio: 1,
                start: of(mascot.start, shows),
                width: of(mascot.size, shows),
                bottom: of((mascot.ground - 1) * mascot.size, height),
              }}
            >
              <Mascot pose={mascot.pose} />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const FILL: ViewStyle = { position: "absolute", top: 0, bottom: 0, start: 0, end: 0 };
