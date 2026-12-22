// Web PageHeader: title, subtitle and actions, and a title alone (design v4 Jobs 303:1709).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { PageHeader } from "./PageHeader";

const meta: Meta = {
  title: "Web/PageHeader",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=303-1709",
  },
};
export default meta;

export const Kinds: StoryObj = {
  render: () => (
    <div className="flex w-[960px] flex-col bg-bg-page p-6 font-sans">
      <PageHeader
        title="Jobs"
        subtitle="Every job of the business"
        actions={
          <>
            <Button variant="secondary" size="sm" icon="download">
              Export
            </Button>
            <Button size="sm" icon="plus">
              New job
            </Button>
          </>
        }
      />
      <PageHeader title="Settings" />
    </div>
  ),
};
