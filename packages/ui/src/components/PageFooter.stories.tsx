// Phone PageFooter: the main button of a page about one thing, and the tiles over it.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { QuickActions } from "./HeadCard";
import { PageFooter } from "./PageFooter";

const meta: Meta = { title: "Phone/PageFooter" };
export default meta;

const nothing = () => undefined;

export const MainButton: StoryObj = {
  render: () => (
    <PageFooter bottomInset={0}>
      <Button onPress={nothing}>Assign</Button>
    </PageFooter>
  ),
};

/** Where and who to call (the contact card of a job). */
export const Links: StoryObj = {
  render: () => (
    <QuickActions
      actions={[
        { label: "Directions", icon: "directions", onPress: nothing },
        { label: "Call", icon: "phone", onPress: nothing },
        { label: "Text", icon: "message", onPress: nothing },
      ]}
    />
  ),
};
