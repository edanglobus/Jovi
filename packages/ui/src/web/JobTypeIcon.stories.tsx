// Every trade and job type icon (B471).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { JOB_TYPE_ICONS, type JobTypeIconName } from "../icons/job-type-names";
import { JobTypeIcon } from "./JobTypeIcon";

const meta: Meta = { title: "Web/JobTypeIcon" };
export default meta;

const NAMES = Object.keys(JOB_TYPE_ICONS) as JobTypeIconName[];

export const Names: StoryObj = {
  render: () => (
    <div className="flex w-90 flex-wrap gap-6 bg-bg-surface p-6 text-text-primary">
      {NAMES.map((name) => (
        <JobTypeIcon key={name} name={name} />
      ))}
    </div>
  ),
};
