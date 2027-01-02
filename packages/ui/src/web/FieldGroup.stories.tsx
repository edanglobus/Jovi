// Web FieldGroup: the rows of New job as one card, one typed in, one with a mistake (design/v4/servlex-look).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { FieldGroup, IconField } from "./FieldGroup";
import { Input } from "./Input";

const meta: Meta = {
  title: "Web/FieldGroup",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=481-36" },
};
export default meta;

export const Typing: StoryObj = {
  render: () => (
    <div className="max-w-[360px] bg-bg-page p-6 font-sans">
      <FieldGroup>
        <IconField icon="phone">
          <Input label="Phone" defaultValue="202-555-0177" />
        </IconField>
        <IconField icon="user">
          <Input label="Name" defaultValue="Kevin Br" autoFocus />
        </IconField>
        <IconField icon="map">
          <Input label="Address" placeholder="Address" error="Required" />
        </IconField>
      </FieldGroup>
    </div>
  ),
};
