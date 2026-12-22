// Web StepTile: done, next, later (link and button) and one that can't be opened; then narrow with
// long words (Figma 308:3031, design/v4/v0-release/web-today-get-started.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { StepTile } from "./StepTile";

const meta: Meta = {
  title: "Web/StepTile",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=308-3031",
  },
};
export default meta;

const noop = () => undefined;

export const Kinds: StoryObj = {
  render: () => (
    <ol className="m-0 grid grid-cols-5 gap-3 bg-bg-surface p-6 font-sans">
      <StepTile
        icon="list"
        mark="Done"
        title="Job types and split"
        line="Check prices and each tech's share"
        done
      />
      <StepTile
        icon="plus"
        mark="Step 2"
        title="Create a job"
        line="Add the next customer call"
        action={
          <Button variant="secondary" size="sm">
            Start
          </Button>
        }
      />
      <StepTile
        icon="circle-check"
        mark="Step 3"
        title="Close a job"
        line="Amount, parts and who was paid"
        href="#jobs"
      />
      <StepTile
        icon="wallet"
        mark="Step 4"
        title="Settle up"
        line="Pay out or collect each week"
        onOpen={noop}
      />
      <StepTile
        icon="users"
        mark="Step 5"
        title="Invite a tech"
        line="Send a join link from your phone"
      />
    </ol>
  ),
};

/** Under 600 px a done step is one line. */
export const SmallScreen: StoryObj = {
  tags: ["small-screen"],
  render: () => (
    <ol className="m-0 grid gap-3 bg-bg-surface p-4 font-sans">
      <StepTile icon="users" mark="Done" title="Invite a tech" line="Send a join link" done />
      <StepTile icon="plus" mark="Done" title="Create a job" line="Add the next call" done />
      <StepTile
        icon="wallet"
        mark="Step 5"
        title="Settle up"
        line="Pay out or collect each week"
        onOpen={noop}
      />
    </ol>
  ),
};

export const Narrow: StoryObj = {
  render: () => (
    <ol className="m-0 grid w-[140px] gap-3 bg-bg-surface p-4 font-sans">
      <StepTile
        icon="wallet"
        mark="Step 5"
        title="Settlementsandreimbursements"
        line="Pay out or collect each week"
        href="#money"
      />
    </ol>
  ),
};
