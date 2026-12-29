// A page with nothing to show in the Servlex look (B937, design/v4/servlex-look/11-empty-and-error.webp): the card
// with one of the 3D things. The web has the same ones (its brand/objects.ts).
import { PictureCard, type PictureCardProps } from "@jovi/ui";
import { Image } from "react-native";

const things = {
  customers: require("../../../assets/things/customers.webp"),
  done: require("../../../assets/things/done.webp"),
  jobs: require("../../../assets/things/jobs.webp"),
  money: require("../../../assets/things/money.webp"),
  search: require("../../../assets/things/search.webp"),
  team: require("../../../assets/things/team.webp"),
  van: require("../../../assets/things/van.webp"),
  works: require("../../../assets/things/works.webp"),
} satisfies Record<string, number>;

export type ThingName = keyof typeof things;

export function ThingCard({
  thing,
  ...card
}: Omit<PictureCardProps, "picture"> & { thing: ThingName }) {
  return (
    <PictureCard
      {...card}
      picture={
        <Image
          source={things[thing]}
          style={{ width: "100%", height: "100%" }}
          resizeMode="contain"
          accessible={false}
          accessibilityIgnoresInvertColors
        />
      }
    />
  );
}
