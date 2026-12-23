// Web DateStepper: a day, and a week across two months (Figma 405:6555, 405:6825).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { DateStepper } from "./DateStepper";

const nothing = () => undefined;

const meta: Meta = {
  title: "Web/DateStepper",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=405-6555",
  },
};
export default meta;

export const Dates: StoryObj = {
  render: () => (
    <div className="flex flex-col items-start gap-4 bg-bg-page p-6 font-sans">
      <DateStepper
        title="Tuesday, December 22"
        back={{ label: "Previous day", onPress: nothing }}
        forward={{ label: "Next day", onPress: nothing }}
      />
      <DateStepper
        title="December 28 to January 3"
        back={{ label: "Previous week", onPress: nothing }}
        forward={{ label: "Next week", onPress: nothing }}
      />
    </div>
  ),
};
