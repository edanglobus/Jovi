// Warning dialog. Figma "Components · Messages & Overlays" (Dialog, Type=Confirm).
// Picture: design/components/14-messages-and-overlays.png
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { colors, space } from "../tokens";
import { ChoiceChips } from "./ChoiceChips";
import { Dialog } from "./Dialog";

const meta: Meta = { title: "Components/Dialog" };
export default meta;

const noop = () => undefined;

export const Kinds: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=62-842",
  },
  render: () => (
    <View style={{ gap: space.xl, width: 360, padding: space.lg, backgroundColor: colors.ink }}>
      <Dialog
        inline
        visible
        onClose={noop}
        title="Mike is busy then"
        body="Mike is booked 10:00 – 11:00 (Job #1042). This job is about 1 h, so it overlaps by 30 min."
        main={{ label: "Pick another tech", onPress: noop }}
        second={{ label: "Assign to Mike anyway", onPress: noop }}
      />
      <Dialog
        inline
        visible
        onClose={noop}
        title="2 changes not sent yet"
        body="1 status move and 1 photo are still on this phone. If you sign out now, they are dropped."
        main={{ label: "Stay signed in", onPress: noop }}
        second={{ label: "Sign out and drop them", onPress: noop, danger: true }}
      />
      <Dialog
        inline
        visible
        onClose={noop}
        title="Mark $120.00 as paid?"
        body="Confirm that you paid Mike. This closes Mike's week and starts a new balance at $0."
        failed="Couldn't complete settlement"
        main={{ label: "Try again", onPress: noop }}
        second={{ label: "Cancel", onPress: noop }}
      />
      <Dialog
        inline
        visible
        onClose={noop}
        title="Mark invoice 1042 for $469.81 as paid?"
        body="This charges nothing and changes no split or balance."
        main={{ label: "Confirm", onPress: noop, disabled: true }}
        second={{ label: "Cancel", onPress: noop }}
      >
        <ChoiceChips
          label="How did the customer pay?"
          choices={["Cash", "Card", "Check", "Zelle", "Venmo"].map((label) => ({
            value: label,
            label,
          }))}
          picked={null}
          onPick={noop}
        />
      </Dialog>
    </View>
  ),
};
