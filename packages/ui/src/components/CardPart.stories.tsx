// Phone CardPart (design/v4/calendar-customers/phone-customers.png): three items of a list that look like one card.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { CardPart } from "./CardPart";
import { ListRow } from "./ListRow";

const meta: Meta = {
  title: "Phone/CardPart",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36",
  },
};
export default meta;

const NAMES = ["Maria Lopez", "Tom Becker", "Ana Silva"];

export const OneCard: StoryObj = {
  render: () => (
    <View>
      {NAMES.map((name, index) => (
        <CardPart
          key={name}
          title={index === 0 ? "Newest first" : undefined}
          isFirst={index === 0}
          isLast={index === NAMES.length - 1}
        >
          <ListRow title={name} line="Lockout, today" />
        </CardPart>
      ))}
    </View>
  ),
};
