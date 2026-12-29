// The round dot of "pick one" in the Servlex look (design/v4/servlex-look/25-pick-one-or-several-phone.webp). A square
// with a check means several. Decoration: the row says it is a radio.
import { View } from "react-native";

export const PickDot = ({ isPicked }: { isPicked: boolean }) => (
  <View
    aria-hidden
    className={`size-6 shrink-0 rounded-full bg-bg-card ${isPicked ? "border-[7px] border-fg-brand" : "border-[1.5px] border-border-strong"}`}
  />
);
