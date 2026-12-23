// Tech share choices in v4 (design/v4/invite-tech/phone-invite-whatsapp.png), here with Job types' words.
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
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=392-6518",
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
