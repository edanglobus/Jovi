// Web Dialog: open, as an alert with an icon, and closed behind its button (keys.spec.ts).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Input } from "./Input";

const meta: Meta = { title: "Web/Dialog" };
export default meta;

function InviteForm() {
  return <Input label="Phone number" placeholder="(512) 555-0100" />;
}

export const Open: StoryObj = {
  render: () => (
    <div className="h-[600px] bg-bg-page p-6 font-sans">
      <Dialog
        defaultOpen
        title="Invite a tech"
        description="They get a text with a link to join your business."
        footer={
          <>
            <Button variant="secondary">Cancel</Button>
            <Button>Send invite</Button>
          </>
        }
      >
        <InviteForm />
      </Dialog>
    </div>
  ),
};

export const Alert: StoryObj = {
  render: () => (
    <div className="h-[600px] bg-bg-page p-6 font-sans">
      <Dialog
        defaultOpen
        role="alertdialog"
        icon="warning"
        title="Cancel job #1042?"
        description="The customer gets a text. The money split is removed."
        footer={
          <>
            <Button variant="secondary">Keep the job</Button>
            <Button variant="destructive">Cancel job</Button>
          </>
        }
      />
    </div>
  ),
};

export const FromATrigger: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <Dialog
        title="Invite a tech"
        description="They get a text with a link to join your business."
        trigger={<Button>Invite a tech</Button>}
        footer={<Button>Send invite</Button>}
      >
        <InviteForm />
      </Dialog>
    </div>
  ),
};
