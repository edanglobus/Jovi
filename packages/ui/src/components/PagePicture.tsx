// Phone PagePicture (design/v4/backgrounds/phone-appearance.png): a small tab page in the colors of a
// look and a background, which may not be the ones on now. Fills its parent; every size is a share of it.
import { type Background, colorsFor, type Look } from "@jovi/tokens";
import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { useNewGroups } from "../group-look";
import { TopFade } from "./TopFade";

export type PagePictureProps = {
  /** `device`: the first half in Light, the second in Dark. */
  look: Look | "device";
  background: Background;
  /** Behind all of it: the street. */
  scene?: ReactNode;
};

export function PagePicture({ look, ...page }: PagePictureProps) {
  if (look !== "device") return <Page look={look} {...page} />;
  return (
    <>
      <Page look="light" {...page} />
      <View style={SECOND_HALF}>
        <View style={WHOLE_FROM_HALF}>
          <Page look="dark" {...page} />
        </View>
      </View>
    </>
  );
}

function Page({ look, background, scene }: PagePictureProps & { look: Look }) {
  const isNewLook = useNewGroups();
  const { bg, border, step, text } = colorsFor(
    look,
    isNewLook && background === "clean" ? "servlex" : background,
  );
  const title: ViewStyle = { ...line(8, "42%"), backgroundColor: text.primary };
  const words: ViewStyle = { ...line(4, "32%"), backgroundColor: text.quaternary };
  const card: ViewStyle = {
    height: "29%",
    marginTop: "6%",
    paddingStart: "10%",
    justifyContent: "center",
    gap: 6,
    borderWidth: isNewLook ? 0 : 1,
    borderRadius: 8,
    borderColor: border.default,
    backgroundColor: bg.card,
  };
  return (
    <View style={{ ...FILL, backgroundColor: bg.page }}>
      <TopFade from={bg.top} to={bg.page} height="100%" />
      {scene}
      <View style={{ ...FILL, paddingHorizontal: "9%", paddingTop: "17%" }}>
        {isNewLook ? (
          // Its slim blue card on Today.
          <View style={{ ...BLUE_CARD, backgroundColor: step.accepted }} />
        ) : (
          <>
            <View style={title} />
            <View style={{ ...words, marginTop: 5, marginBottom: "3%" }} />
          </>
        )}
        {["first", "second"].map((name) => (
          <View key={name} style={card}>
            <View style={{ ...title, height: 5, width: "60%" }} />
            <View style={{ ...words, width: "42%" }} />
          </View>
        ))}
      </View>
    </View>
  );
}

const FILL: ViewStyle = { position: "absolute", top: 0, bottom: 0, start: 0, end: 0 };
const BLUE_CARD: ViewStyle = { height: "14%", borderRadius: 6 };
const SECOND_HALF: ViewStyle = { ...FILL, start: "50%", overflow: "hidden" };
const WHOLE_FROM_HALF: ViewStyle = { ...FILL, start: "-100%" };
const line = (height: number, width: ViewStyle["width"]): ViewStyle => ({
  height,
  width,
  borderRadius: height / 2,
});
