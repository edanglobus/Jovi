// Phone TabBar (design/v4/ux-review/phone-owner-today.png).
import { tokens } from "@jovi/tokens";
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { TabBar } from "./TabBar";

const meta: Meta = {
  title: "Phone/TabBar",
  parameters: {
    layout: "fullscreen",
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36",
  },
};
export default meta;

const items = [
  { id: "today", label: "Today", icon: "home" },
  { id: "jobs", label: "Jobs", icon: "briefcase" },
  { id: "money", label: "Money", icon: "wallet" },
  { id: "me", label: "Me", icon: "user" },
] as const;
const newJob = { label: "New job", icon: "plus", onPress: () => undefined } as const;

const FULL = {
  height: "100vh" as unknown as number,
  backgroundColor: tokens.color.semantic.bg.page,
};
const PAGE = { flex: 1, padding: 20 };

/** The page behind the bar counts its presses, to show that the bar lets them through. */
function Screen({ children }: { children: ReactNode }) {
  const [presses, setPresses] = useState(0);
  return (
    <View style={FULL}>
      <Pressable style={PAGE} onPress={() => setPresses((count) => count + 1)}>
        <Text>{`Page pressed ${presses}`}</Text>
      </Pressable>
      {children}
    </View>
  );
}

function Bar({ action, bottomInset }: { action?: typeof newJob; bottomInset: number }) {
  const [active, setActive] = useState("today");
  return (
    <Screen>
      <TabBar
        items={items}
        active={active}
        onSelect={setActive}
        action={action ?? null}
        bottomInset={bottomInset}
      />
    </Screen>
  );
}

export const WithAction: StoryObj = {
  render: () => <Bar action={newJob} bottomInset={34} />,
};

export const NoAction: StoryObj = {
  render: () => <Bar bottomInset={0} />,
};

export const RightToLeft: StoryObj = {
  render: () => (
    <div dir="rtl">
      <Bar action={newJob} bottomInset={34} />
    </div>
  ),
};
