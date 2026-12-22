// Web Card: the Ledger surface, with the primitives inside (Figma 287:36, 303:1937 cards).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Avatar } from "./Avatar";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Card } from "./Card";

const meta: Meta = {
  title: "Web/Card",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

export const Surface: StoryObj = {
  render: () => (
    <div className="flex max-w-[420px] flex-col gap-4 bg-bg-page p-6 font-sans">
      <Card>
        <p className="m-0 text-title text-text-primary">Next job</p>
        <p className="m-0 text-body-small text-text-tertiary">Lockout, 42 Elm St, 10:30</p>
      </Card>
      <Card className="flex items-center gap-3 p-3">
        <Avatar name="Dana Rosen" />
        <div className="flex flex-1 flex-col">
          <span className="text-label text-text-primary">Dana Rosen</span>
          <Badge tone="success">Done</Badge>
        </div>
        <Button variant="secondary" size="sm">
          Open
        </Button>
      </Card>
    </div>
  ),
};
