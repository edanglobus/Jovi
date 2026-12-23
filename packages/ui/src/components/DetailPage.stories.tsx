// Phone DetailPage (design/v4/ux-review/phone-tech-job.png), as the tech's job page uses it.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { Button } from "./Button";
import { DetailPage } from "./DetailPage";
import { GroupCard } from "./GroupCard";
import { HeadCard } from "./HeadCard";
import { InfoRow } from "./InfoRow";

const meta: Meta = {
  title: "Phone/DetailPage",
  parameters: {
    layout: "fullscreen",
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3130",
  },
};
export default meta;

const FULL = { height: "100vh" as unknown as number };
const nothing = () => undefined;

export const WithFooter: StoryObj = {
  render: () => (
    <View style={FULL}>
      <DetailPage
        title="#1042"
        onBack={nothing}
        backLabel="Back"
        footer={<Button icon="check">I've arrived</Button>}
        insets={{ top: 59, bottom: 34 }}
      >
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
        <GroupCard title="Know before you go">
          <InfoRow
            icon="message"
            label="Note from the office"
            value="Locked out, dog in the yard"
          />
          <InfoRow icon="briefcase" label="Lock" value="Front door, deadbolt" />
          <InfoRow icon="wallet" label="Price told on the phone" value="$185.00" />
        </GroupCard>
        <GroupCard title="Where">
          <InfoRow icon="map" label="Address" value="12 Oak St, Austin, TX 78701" />
        </GroupCard>
        <View>
          <Button variant="tertiary">Customer canceled</Button>
          <Button variant="tertiary">Give job back</Button>
        </View>
      </DetailPage>
    </View>
  ),
};
