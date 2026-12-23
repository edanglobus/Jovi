// Phone HeadCard (design/v4/ux-review/phone-tech-job.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { HeadCard } from "./HeadCard";

const meta: Meta = {
  title: "Phone/HeadCard",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3130",
  },
};
export default meta;

const nothing = () => undefined;

export const TechJob: StoryObj = {
  render: () => (
    <HeadCard
      steps={{
        label: "Step 2 of 4, On the way",
        names: ["Accepted", "On the way", "Arrived", "Done"],
        current: 2,
      }}
      title="Lockout"
      line="Sarah Miller · Today 10:30 AM, about 1 hour"
      actions={[
        { label: "Directions", icon: "directions", onPress: nothing },
        { label: "Call", icon: "phone", onPress: nothing },
        { label: "Text", icon: "message", onPress: nothing },
      ]}
    />
  ),
};
