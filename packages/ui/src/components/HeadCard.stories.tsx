// Phone HeadCard (design/v4/ux-review/phone-tech-job.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Badge } from "./Badge";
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
      place={{ street: "230 Highland Avenue", city: "Springfield, NJ 07081" }}
      actions={[
        { label: "Directions", icon: "directions", onPress: nothing },
        { label: "Call", icon: "phone", onPress: nothing },
        { label: "Text", icon: "message", onPress: nothing },
      ]}
    />
  ),
};

/** An invoice (design/v4/v0-release/phone-invoice.png). */
export const Invoice: StoryObj = {
  render: () => (
    <HeadCard
      title="Invoice 1042"
      amount="$469.81"
      end={<Badge tone="warning">Unpaid</Badge>}
      line="Sent Dec 22, 2026 to sarah.miller@example.com · due on receipt"
    />
  ),
};
