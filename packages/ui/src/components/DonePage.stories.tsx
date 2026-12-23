// Phone DonePage: a closed job (design v4, Figma 413:691).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Image, View } from "react-native";
import { peek } from "../../testing/story-pictures";
import { Button } from "./Button";
import { Card } from "./Card";
import { DonePage } from "./DonePage";
import { MoneyLines } from "./MoneyLines";

const meta: Meta = {
  title: "Phone/DonePage",
  parameters: {
    layout: "fullscreen",
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=413-691",
  },
};
export default meta;

export const JobClosed: StoryObj = {
  render: () => (
    <View style={{ height: "100vh" as unknown as number }}>
      <DonePage
        picture={<Image source={peek} style={{ width: 240, height: 240 }} />}
        title="All split"
        subtitle="Job #1042"
        footer={<Button>Next job</Button>}
        bottomInset={34}
      >
        <Card>
          <MoneyLines
            lines={[
              { key: "paid", label: "Customer paid", amount: "$185.00" },
              { key: "keep", label: "You keep", amount: "$72.55", look: "positive" },
              { key: "give", label: "You give the business", amount: "$112.45" },
            ]}
          />
        </Card>
      </DonePage>
    </View>
  ),
};
