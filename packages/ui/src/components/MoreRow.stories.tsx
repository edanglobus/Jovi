// Phone MoreRow (design/v4/ux-review/phone-new-job.png): the rest of New job, closed and open.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Input } from "./Input";
import { MoreRow } from "./MoreRow";

const meta: Meta = {
  title: "Phone/MoreRow",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=331-3368",
  },
};
export default meta;

// Stories only show the look: a press does nothing.
const noop = () => undefined;

const row = (open: boolean) => (
  <MoreRow
    open={open}
    onOpenChange={noop}
    label="Add price, notes or source"
    title="Price, notes and source"
    hideLabel="Hide"
  >
    <Input label="Price" hint="Usually $120 to $220" />
    <Input label="Notes for the tech" multiline />
  </MoreRow>
);

export const Closed: StoryObj = { render: () => row(false) };
export const Open: StoryObj = { render: () => row(true) };
