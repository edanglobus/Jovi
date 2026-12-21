// Tech share choices. Figma "Business settings / Job types / Tech share sheet" (252:9341), the
// same card as "Owner job / Tech share / Sheet" (208:8595).
// Picture: design/mobile/new-close-photo-big-exports-invite-and-job-edits/business-settings-job-types-tech-share-sheet.png
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { colors, space } from "../tokens";
import { ShareChoices } from "./ShareChoices";

const meta: Meta = { title: "Components/ShareChoices" };
export default meta;

// Stories only show the look: a pick or a step does nothing.
const noop = () => undefined;

const own = { label: "Each tech's own share", detail: "Dani 35% · Mike 35% · Carlos 40%" };
const custom = {
  label: "Custom for this job type",
  hint: "Whole percents, 0 to 100",
  percent: 40,
  less: "Less 1 percent",
  more: "More 1 percent",
};

export const Picks: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=252-9341",
  },
  render: () => (
    // On a sheet: the card's fill shows against the surface.
    <View style={{ gap: space.lg, width: 360, padding: space.lg, backgroundColor: colors.surface }}>
      <ShareChoices
        follow={{ ...own, picked: false }}
        custom={{ ...custom, picked: true }}
        onPick={noop}
        onStep={noop}
      />
      <ShareChoices
        follow={{ ...own, picked: true }}
        custom={{ ...custom, picked: false }}
        onPick={noop}
        onStep={noop}
      />
    </View>
  ),
};
