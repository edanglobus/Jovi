// Web PageHeader: title, subtitle and actions, and a title alone (design v4 Jobs 303:1709).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { PageHeader } from "./PageHeader";
import { TextLink } from "./TextLink";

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

/** A page about one thing: the way back above, its status beside the title (Figma 309:2705). */
export const OneThing: StoryObj = {
  render: () => (
    <div className="flex w-[960px] flex-col bg-bg-page p-6 font-sans">
      <PageHeader
        eyebrow="Jobs / #1042"
        title="Estimate E-1007"
        badge={<Badge>Draft</Badge>}
        subtitle="Job #1042 · Sarah Miller · Smart lock install"
        actions={<Button>Mark as sent</Button>}
      />
    </div>
  ),
};

/** One person's page: the way back and their Avatar (Figma 375:6761). */
export const OnePerson: StoryObj = {
  render: () => (
    <div className="flex w-[960px] flex-col bg-bg-page p-6 font-sans">
      <PageHeader
        eyebrow={
          <TextLink href="#insights" icon="chevron-back">
            Insights
          </TextLink>
        }
        title="Dani Reyes"
        avatar="Dani Reyes"
        subtitle="35% share, only jobs for Bright Home"
        actions={
          <Button variant="secondary" icon="phone">
            Call
          </Button>
        }
      />
    </div>
  ),
};
