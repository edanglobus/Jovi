// Phone PictureCard: a page with nothing to show in the Servlex look (design/v4/servlex-look/11-empty-and-error).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Image, View } from "react-native";
import { peek } from "../../testing/story-pictures";
import { NewGroups } from "../group-look";
import { Button } from "./Button";
import { PictureCard } from "./PictureCard";
import { StateCard } from "./StateCard";

const meta: Meta = {
  title: "Phone/PictureCard",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi" },
};
export default meta;

const noop = () => undefined;
const picture = <Image source={peek} style={{ width: 140, height: 140 }} />;

export const Kinds: StoryObj = {
  render: () => (
    <NewGroups>
      <View className="gap-6 bg-bg-page p-4" style={{ width: 390 }}>
        <PictureCard
          picture={picture}
          title="Your first job starts with a phone call"
          body="Write down who called and where. Then pick who goes."
        >
          <Button icon="plus">New job</Button>
        </PictureCard>
        <PictureCard picture={picture} title="Nothing fits" />
        <StateCard
          inline
          tone="warning"
          title="No connection"
          body="Your jobs show when you're back online."
          action={{ label: "Try again", onPress: noop }}
        />
        <StateCard inline tone="neutral" title="Loading the jobs" />
      </View>
    </NewGroups>
  ),
};
