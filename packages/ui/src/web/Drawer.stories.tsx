// Web Drawer: a job at the inline end, open, and closed behind its button (keys.spec.ts).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Drawer } from "./Drawer";

const meta: Meta = { title: "Web/Drawer" };
export default meta;

function JobBody() {
  return (
    <dl className="m-0 flex flex-col gap-4">
      {[
        ["Customer", "Sarah Miller · (512) 201-4410"],
        ["Address", "12 Oak St, Austin, TX 78701"],
        ["Time", "Today, 10:30 AM · about 1 hr"],
      ].map(([term, value]) => (
        <div key={term} className="flex flex-col gap-0.5">
          <dt className="text-caption text-text-tertiary">{term}</dt>
          <dd className="m-0 text-body-small text-text-primary">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const footer = (
  <>
    <Button variant="secondary">Edit</Button>
    <Button icon="check">Close the job</Button>
  </>
);

export const Open: StoryObj = {
  render: () => (
    <div className="h-[600px] bg-bg-page p-6 font-sans">
      <Drawer
        defaultOpen
        title="Lockout · #1042"
        eyebrow={<Badge tone="info">In progress</Badge>}
        closeLabel="Close"
        footer={footer}
      >
        <JobBody />
      </Drawer>
    </div>
  ),
};

export const FromATrigger: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <Drawer
        title="Job #1042"
        closeLabel="Close"
        trigger={<Button variant="secondary">Open job #1042</Button>}
        footer={footer}
      >
        <JobBody />
      </Drawer>
    </div>
  ),
};
