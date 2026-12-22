// Phone StepRow: done, next with Start, later, one that can't be opened, and a long title at 320
// (Figma 294:732, design/v4/v0-release/phone-get-started.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Button } from "./Button";
import { Card } from "./Card";
import { StepRow } from "./StepRow";

const meta: Meta = {
  title: "Phone/StepRow",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=294-732",
  },
};
export default meta;

const noop = () => undefined;
const start = (
  <Button size="sm" onPress={noop}>
    Start
  </Button>
);

export const Kinds: StoryObj = {
  render: () => (
    <Card>
      <StepRow number={1} title="Check your job types and split" done />
      <StepRow number={2} title="Invite your first tech" done />
      <StepRow number={3} title="Create your first job" end={start} />
      <StepRow number={4} title="Close your first job" onPress={noop} />
      <StepRow number={5} title="Settle up with a tech" />
    </Card>
  ),
};

export const Narrow: StoryObj = {
  render: () => (
    <View style={{ width: 320, gap: space.lg }}>
      <Card>
        <StepRow
          number={1}
          title="Check your job types, prices and each tech's share"
          end={start}
        />
      </Card>
    </View>
  ),
};
